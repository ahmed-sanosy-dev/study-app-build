// إثبات R0.1: دخول حقيقي عبر supabase-js (على بديل محلي لـGoTrue)،
// RLS مفعّلة على مسار الإنتاج نفسه، ورفع مباشر برابط موقّع من غير ما يعدي على الفانكشن.
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { startMockGotrue } from './mock-gotrue.mjs';

const DB_PORT = 5433;
const APP_PORT = 3100;
const AUTH_PORT = 54321;
const APP = `http://127.0.0.1:${APP_PORT}`;

process.env.DATABASE_URL = process.env.DATABASE_URL || `postgres://postgres@127.0.0.1:${DB_PORT}/postgres`;
process.env.PGSSLMODE = 'disable';
process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${AUTH_PORT}`;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'mock-anon-key';
process.env.SESSION_SECRET = 'test-secret-r01';
process.env.RLS_STRICT = '1';
process.env.STORAGE_DIR = path.join(process.cwd(), 'data', 'storage-test');
fs.rmSync(process.env.STORAGE_DIR, { recursive: true, force: true });

const checks = [];
const check = (name, ok, extra = '') => {
  checks.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${extra ? ' :: ' + extra : ''}`);
};

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

async function waitFor(fn, ms = 60000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

const children = [];
function run(cmd, args, env) {
  const child = spawn(cmd, args, { cwd: process.cwd(), env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  return child;
}

const auth = await startMockGotrue(AUTH_PORT);
console.log('mock gotrue up on', AUTH_PORT);

let dbChild = null;
if (!(await portOpen(DB_PORT))) {
  dbChild = run('node', ['scripts/dev-db.mjs'], {});
  if (!(await waitFor(() => portOpen(DB_PORT), 40000))) throw new Error('dev-db مفتحش');
}

// الترحيلات (بما فيها ملفات R0.1 الجديدة)
const migrate = run('node', ['scripts/migrate.mjs'], {});
await new Promise((resolve) => migrate.on('exit', resolve));

// سيرفر التطبيق بنفس إعدادات الإنتاج (Supabase Auth على البديل المحلي)
const app = run('npm', ['run', 'dev'], {});
if (!(await waitFor(async () => (await fetch(APP + '/login').then((r) => r.status).catch(() => 0)) === 200, 90000))) {
  console.log('app did not start');
  process.exit(1);
}

const { createClient } = await import('@supabase/supabase-js');
const { asUser, query } = await import('../lib/db.mjs');
const { getSubject } = await import('../lib/repo.mjs');
const { beginUpload, finishUpload } = await import('../lib/upload.mjs');
const { statObject } = await import('../lib/storage.mjs');

const EMAIL = 'ahmed@test.local';
const PASSWORD = 'study-app-2026';
const authClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// 1) حساب جديد عن طريق supabase-js
const signUp = await authClient.auth.signUp({ email: EMAIL, password: PASSWORD, options: { data: { full_name: 'أحمد' } } });
check('signUp عن طريق supabase-js رجع جلسة', Boolean(signUp.data?.session?.access_token), signUp.error?.message || '');

// 2) دخول بكلمة سر صح
const signIn = await authClient.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
const userId = signIn.data?.user?.id;
check('دخول بكلمة سر صح رجع مستخدم', Boolean(userId), signIn.error?.message || '');

// 3) كلمة سر غلط
const bad = await authClient.auth.signInWithPassword({ email: EMAIL, password: 'wrong-password-1' });
check('كلمة سر غلط مرفوضة', Boolean(bad.error) && !bad.data?.session, bad.error?.message || '');

// 4) التحقق من التوكن
const who = await authClient.auth.getUser(signIn.data.session.access_token);
check('getUser بيرجع نفس المستخدم', who.data?.user?.id === userId);

// 5) تهيئة الحساب: بروفايل + أول فريق (بصلاحيات المستخدم نفسه)
const teamId = await asUser(userId, async () => {
  await query('insert into profiles (id, full_name) values ($1,$2) on conflict (id) do nothing', [userId, 'أحمد']);
  const rows = await query('select ensure_team($1) as id', ['فريق أحمد']);
  return rows[0].id;
});
check('ensure_team عملت فريق للمستخدم', Boolean(teamId));

// 6) RLS: مادة بتتكتب بصلاحيات صاحبها
const subject = await asUser(userId, async () =>
  (await query("insert into subjects (team_id, owner_id, scope, name) values ($1,$2,'team',$3) returning *", [teamId, userId, 'كيمياء عضوية']))[0]
);
check('مادة اتعملت داخل سياق المستخدم', Boolean(subject?.id));

// 7) RLS: مستخدم تاني مش بيشوفها
const other = await authClient.auth.signUp({ email: 'other@test.local', password: 'study-app-2026' });
const otherId = other.data?.user?.id;
const otherTeam = await asUser(otherId, async () => {
  await query('insert into profiles (id) values ($1) on conflict (id) do nothing', [otherId]);
  return (await query('select ensure_team($1) as id', ['فريق تاني']))[0].id;
});
const seenByOther = await asUser(otherId, async () => (await query('select id from subjects where id = $1', [subject.id])).length);
check('مستخدم بره الفريق مش شايف المادة', seenByOther === 0, 'rows=' + seenByOther);

// 8) نفس المستخدم شايفها
const seenByOwner = await asUser(userId, async () => (await query('select id from subjects where id = $1', [subject.id])).length);
check('صاحب المادة شايفها', seenByOwner === 1);

// 9) استعلام بره سياق مستخدم مرفوض (RLS_STRICT)
let strictBlocked = false;
try {
  await query('select 1');
} catch {
  strictBlocked = true;
}
check('استعلام بره سياق المستخدم مرفوض', strictBlocked);

// 10) رفع مباشر: رابط موقّع + PUT على السيرفر + تثبيت الصف
const pdf = fs.readFileSync(path.join(process.cwd(), 'test-fixtures', 'lecture.pdf'));
const checksum = (await import('node:crypto')).createHash('sha256').update(pdf).digest('hex');

const begin = await asUser(userId, async () => {
  const s = await getSubject({ userId, teamId, id: subject.id });
  return beginUpload({ userId, teamId, subject: s, fileName: 'محاضرة-الخلية.pdf', size: pdf.length, checksum });
});
check('beginUpload رجّع رابط رفع موقّع', Boolean(begin.uploadUrl), begin.driver || begin.error || '');

const put = await fetch(APP + begin.uploadUrl, { method: 'PUT', body: pdf, headers: { 'content-type': 'application/pdf' } });
check('PUT على الرابط الموقّع نجح', put.ok, 'status=' + put.status);

const finished = await asUser(userId, async () => finishUpload({ userId, sourceId: begin.sourceId, size: pdf.length }));
check('finishUpload ثبّت الصف', Boolean(finished.ok), JSON.stringify(finished));
check('حجم الملف على التخزين مطابق', finished.size === pdf.length, 'storage=' + finished.size + ' file=' + pdf.length);

// 11) نفس الملف تاني = تكرار
const again = await asUser(userId, async () => {
  const s = await getSubject({ userId, teamId, id: subject.id });
  return beginUpload({ userId, teamId, subject: s, fileName: 'محاضرة-الخلية.pdf', size: pdf.length, checksum });
});
check('نفس الملف اترفض كتكرار', again.duplicate === true);

// 12) توكن رفع مزيف مرفوض
const forged = await fetch(APP + '/api/storage/put?path=' + encodeURIComponent(begin.objectPath) + '&exp=' + (Date.now() + 60000) + '&token=bogus', {
  method: 'PUT',
  body: pdf,
});
check('توكن رفع مزيف مرفوض', forged.status === 403, 'status=' + forged.status);

// 13) الدخول من الواجهة: تسجيل حساب ثم صفحة المواد بكوكي الجلسة
const form = new URLSearchParams({ email: 'ui@test.local', password: PASSWORD, full_name: 'واجهة' });
const signupRes = await fetch(APP + '/api/auth/signup', { method: 'POST', body: form, redirect: 'manual' });
const cookies = signupRes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
check('تسجيل من الواجهة عمل جلسة', signupRes.status === 303 && cookies.includes('auth-token'), 'status=' + signupRes.status + ' cookie=' + (cookies ? 'yes' : 'no'));

const home = await fetch(APP + '/', { headers: { cookie: cookies } });
const homeHtml = await home.text();
check('صفحة المواد بجلسة حقيقية', home.status === 200 && homeHtml.includes('المواد'), 'status=' + home.status);

const homeNoCookie = await fetch(APP + '/', { redirect: 'manual' });
check('من غير جلسة بيحول على /login', homeNoCookie.status === 307 || homeNoCookie.status === 303);

const badLogin = await fetch(APP + '/api/auth/signin', { method: 'POST', body: new URLSearchParams({ email: EMAIL, password: 'nope-nope-1' }), redirect: 'manual' });
check('كلمة سر غلط من الواجهة بترجع لصفحة الدخول بخطأ', badLogin.status === 303 && String(badLogin.headers.get('location')).includes('error=1'));

const okLogin = await fetch(APP + '/api/auth/signin', { method: 'POST', body: new URLSearchParams({ email: EMAIL, password: PASSWORD }), redirect: 'manual' });
check('دخول صحيح من الواجهة بيوصل للمواد', okLogin.status === 303 && new URL(okLogin.headers.get('location')).pathname === '/');

const passed = checks.filter((c) => c.ok).length;
console.log(`\n${passed}/${checks.length} passed`);

for (const child of children) child.kill('SIGTERM');
await auth.close();
process.exit(passed === checks.length ? 0 : 1);
