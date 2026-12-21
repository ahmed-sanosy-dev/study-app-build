// R0.1 — الجزء الأول: منطق الدخول (supabase-js على بديل محلي لـGoTrue)، وRLS على مسار الإنتاج،
// ومسار الرفع الموقّع من غير سيرفر. قاعدة PGlite جوه نفس العملية، فمفيش اتصالات متزامنة.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { startMockGotrue } from './mock-gotrue.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r01db-'));
process.env.PGLITE_DIR = path.join(tmp, 'pg');
process.env.STORAGE_DIR = path.join(tmp, 'storage');
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54329';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'mock-anon-key';
process.env.SESSION_SECRET = 'test-secret-r01';
process.env.RLS_STRICT = '1';
delete process.env.DATABASE_URL;
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

const checks = [];
const check = (name, ok, extra = '') => {
  checks.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${extra ? ' :: ' + extra : ''}`);
};

const auth = await startMockGotrue(54329);

const { getClient, asUser, query } = await import('../lib/db.mjs');
const { createClient } = await import('@supabase/supabase-js');
const { getSubject, listSources } = await import('../lib/repo.mjs');
const { beginUpload, finishUpload } = await import('../lib/upload.mjs');
const { ensureBootstrapped, bootstrapUser } = await import('../lib/bootstrap.mjs');
const { verifySignedUpload, putObject, statObject } = await import('../lib/storage.mjs');

const client = await getClient();
const root = path.join(import.meta.dirname, '..');
for (const dir of ['db/local', 'db/migrations']) {
  for (const file of fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.sql')).sort()) {
    await client.exec(fs.readFileSync(path.join(root, dir, file), 'utf8'));
  }
}

const EMAIL = 'ahmed@test.local';
const PASSWORD = 'study-app-2026';
const supa = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const signUp = await supa.auth.signUp({ email: EMAIL, password: PASSWORD, options: { data: { full_name: 'أحمد' } } });
check('signUp عن طريق supabase-js رجع جلسة', Boolean(signUp.data?.session?.access_token), signUp.error?.message || '');

const signIn = await supa.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
const userId = signIn.data?.user?.id;
check('دخول بكلمة سر صح', Boolean(userId), signIn.error?.message || '');

const bad = await supa.auth.signInWithPassword({ email: EMAIL, password: 'wrong-password-1' });
check('كلمة سر غلط مرفوضة', Boolean(bad.error) && !bad.data?.session);

const who = await supa.auth.getUser(signIn.data.session.access_token);
check('getUser بيرجع نفس المستخدم', who.data?.user?.id === userId);

// التهيئة: بروفايل + أول فريق، بصلاحيات المستخدم نفسه
const teamId = await asUser(userId, async () => {
  await query('insert into profiles (id, full_name) values ($1,$2) on conflict (id) do nothing', [userId, 'أحمد']);
  return (await query('select ensure_team($1) as id', ['فريق أحمد']))[0].id;
});
check('ensure_team عملت فريق للمستخدم', Boolean(teamId));

const subject = await asUser(userId, async () =>
  (await query("insert into subjects (team_id, owner_id, scope, name) values ($1,$2,'team',$3) returning *", [teamId, userId, 'كيمياء عضوية']))[0]
);
check('مادة اتعملت داخل سياق المستخدم', Boolean(subject?.id));

const other = await supa.auth.signUp({ email: 'other@test.local', password: PASSWORD });
const otherId = other.data?.user?.id;
await asUser(otherId, async () => {
  await query('insert into profiles (id) values ($1) on conflict (id) do nothing', [otherId]);
  await query('select ensure_team($1) as id', ['فريق تاني']);
});
const seenByOther = await asUser(otherId, async () => (await query('select id from subjects where id = $1', [subject.id])).length);
check('مستخدم بره الفريق مش شايف المادة', seenByOther === 0, 'rows=' + seenByOther);

const seenByOwner = await asUser(userId, async () => (await query('select id from subjects where id = $1', [subject.id])).length);
check('صاحب المادة شايفها', seenByOwner === 1);

let strictBlocked = false;
try {
  await query('select 1');
} catch {
  strictBlocked = true;
}
check('استعلام بره سياق المستخدم مرفوض (RLS_STRICT)', strictBlocked);

// الرفع الموقّع
const pdf = fs.readFileSync(path.join(root, 'test-fixtures', 'lecture.pdf'));
const checksum = crypto.createHash('sha256').update(pdf).digest('hex');

const begin = await asUser(userId, async () => {
  const s = await getSubject({ userId, teamId, id: subject.id });
  return beginUpload({ userId, teamId, subject: s, fileName: 'محاضرة-الخلية.pdf', size: pdf.length, checksum });
});
check('beginUpload رجّع رابط رفع موقّع', Boolean(begin.uploadUrl) && begin.driver === 'local', begin.error || '');

const parsed = new URL('http://x' + begin.uploadUrl);
const goodToken = verifySignedUpload({
  objectPath: parsed.searchParams.get('path'),
  expiresAt: Number(parsed.searchParams.get('exp')),
  token: parsed.searchParams.get('token'),
});
check('التوكن الموقّع صح', goodToken === true);

const forgedToken = verifySignedUpload({
  objectPath: parsed.searchParams.get('path'),
  expiresAt: Number(parsed.searchParams.get('exp')),
  token: 'bogus',
});
check('توكن مزيف مرفوض', forgedToken === false);

await putObject(begin.objectPath, pdf, 'application/pdf');
const finished = await asUser(userId, async () => finishUpload({ userId, sourceId: begin.sourceId, size: pdf.length }));
check('finishUpload ثبّت المسار على الصف', Boolean(finished.ok), JSON.stringify(finished));
check('حجم الملف على التخزين مطابق', finished.size === pdf.length, 'storage=' + finished.size + ' file=' + pdf.length);
check('statObject بيشوف الملف', (await statObject(begin.objectPath))?.size === pdf.length);

const again = await asUser(userId, async () => {
  const s = await getSubject({ userId, teamId, id: subject.id });
  return beginUpload({ userId, teamId, subject: s, fileName: 'محاضرة-الخلية.pdf', size: pdf.length, checksum });
});
check('نفس الملف اترفض كتكرار', again.duplicate === true);

const sourcesForOwner = await asUser(userId, async () => (await listSources({ userId, subjectId: subject.id })).length);
check('صاحب المادة شايف المحاضرة', sourcesForOwner === 1);
const sourcesForOther = await asUser(otherId, async () => (await query('select id from sources where id = $1', [begin.sourceId])).length);
check('مستخدم بره الفريق مش شايف المحاضرة', sourcesForOther === 0);

// التهيئة لما تأكيد البريد يأجل أول جلسة (idempotent، مفيش فريق مكرر)
const late = await supa.auth.signUp({ email: 'late@test.local', password: PASSWORD });
const lateId = late.data.user.id;
const beforeRows = await asUser(lateId, async () => (await query('select count(*)::int as n from team_members where user_id = auth.uid()'))[0].n);
check('مستخدم جديد بعد التأكيد لسه من غير فريق', beforeRows === 0);

const firstRun = await asUser(lateId, async () => ensureBootstrapped({ id: lateId, email: 'late@test.local', fullName: 'متأخر' }));
const teamsAfter = await asUser(lateId, async () => await query('select team_id from team_members where user_id = auth.uid()'));
check('التهيئة عند أول دخول عملت فريق واحد', firstRun === true && teamsAfter.length === 1, 'teams=' + teamsAfter.length);

const secondRun = await asUser(lateId, async () => ensureBootstrapped({ id: lateId, email: 'late@test.local' }));
const teamsAgain = await asUser(lateId, async () => await query('select team_id from team_members where user_id = auth.uid()'));
check('التهيئة تاني مش بتعمل فريق مكرر', secondRun === false && teamsAgain.length === 1 && teamsAgain[0].team_id === teamsAfter[0].team_id);

const profileRows = await asUser(lateId, async () => (await query('select id from profiles where id = auth.uid()')).length);
check('البروفايل اتعمل مع الفريق', profileRows === 1);

// نفس الدالة اللي signIn بينادي عليها
const bootUser = await supa.auth.signUp({ email: 'boot@test.local', password: PASSWORD });
await bootstrapUser({ userId: bootUser.data.user.id, fullName: 'تاني', email: 'boot@test.local' });
const bootTeams = await asUser(bootUser.data.user.id, async () => await query('select team_id from team_members where user_id = auth.uid()'));
check('bootstrapUser عند الدخول بتعمل فريق', bootTeams.length === 1);

const passed = checks.filter((c) => c.ok).length;
console.log(`\n${passed}/${checks.length} passed`);
await client.close();
await auth.close();
process.exit(passed === checks.length ? 0 : 1);
