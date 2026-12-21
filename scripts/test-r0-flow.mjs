// إثبات مسار R0 كامل بنفس الموديولات اللي التطبيق بيستخدمها:
// مستخدم جديد → تحقق الدخول → رفع PDF → الملف على التخزين → صف في القاعدة → منع التكرار.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r0flow-'));
process.env.PGLITE_DIR = path.join(tmp, 'pg');
process.env.STORAGE_DIR = path.join(tmp, 'storage');
delete process.env.DATABASE_URL;
delete process.env.SUPABASE_URL;

const { getClient, query } = await import('../lib/db.mjs');
const { createUser, verifyLogin } = await import('../lib/users.mjs');
const { myTeam, createSubject, listSubjects, listSources, getSubject } = await import('../lib/repo.mjs');
const { saveUpload } = await import('../lib/upload.mjs');

const checks = [];
const check = (name, ok, extra = '') => {
  checks.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${extra ? ' :: ' + extra : ''}`);
};

const client = await getClient();
const root = path.join(import.meta.dirname, '..');
for (const dir of ['db/local', 'db/migrations']) {
  for (const file of fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.sql')).sort()) {
    await client.exec(fs.readFileSync(path.join(root, dir, file), 'utf8'));
  }
}

// 1) حساب جديد
const userId = await createUser({ email: 'ahmed@example.com', password: 'study-app-2026', fullName: 'أحمد' });
check('حساب جديد اتعمل', Boolean(userId));
const teamRows = await query('insert into teams (name, owner_id) values ($1,$2) returning id', ['فريق أحمد', userId]);
const teamId = teamRows[0].id;
await query("insert into team_members (team_id, user_id, role) values ($1,$2,'owner')", [teamId, userId]);

// 2) الدخول
const good = await verifyLogin({ email: 'ahmed@example.com', password: 'study-app-2026' });
const bad = await verifyLogin({ email: 'ahmed@example.com', password: 'غلط-خالص' });
check('دخول بكلمة السر الصح', good === userId);
check('كلمة سر غلط مرفوضة', bad === null);
const upper = await verifyLogin({ email: 'AHMED@Example.com ', password: 'study-app-2026' });
check('الإيميل مش حساس لحالة الحروف', upper === userId);

// 3) مادة في المكتبة المشتركة
const team = await myTeam(userId);
const subject = await createSubject({ userId, teamId: team.id, name: 'كيمياء عضوية', scope: 'team' });
check('مادة اتعملت في مكتبة الفريق', subject.scope === 'team');
const listed = await listSubjects({ userId, teamId: team.id });
check('المادة ظاهرة في القائمة', listed.some((s) => s.id === subject.id));

// 4) رفع PDF حقيقي
const pdfPath = path.join(root, 'test-fixtures', 'lecture.pdf');
const pdfBytes = fs.readFileSync(pdfPath);
const file = { name: 'محاضرة 1.pdf', arrayBuffer: async () => pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) };
const subjectRow = await getSubject({ userId, teamId: team.id, id: subject.id });
const upload = await saveUpload({ userId, teamId: team.id, subject: subjectRow, file });
check('الرفع نجح', upload.duplicate === false && Boolean(upload.source.id));

const onDisk = path.join(process.env.STORAGE_DIR, upload.objectPath);
check('الملف وصل التخزين', fs.existsSync(onDisk), upload.objectPath);
check('حجم الملف على التخزين مطابق', fs.existsSync(onDisk) && fs.statSync(onDisk).size === pdfBytes.length);

const stored = await query('select storage_path, checksum, status from sources where id = $1', [upload.source.id]);
check('الصف اتسجل بمسار التخزين والبصمة', stored[0].storage_path === upload.objectPath && stored[0].checksum.length === 64);

// 5) نفس الملف تاني
const again = await saveUpload({ userId, teamId: team.id, subject: subjectRow, file });
check('نفس الملف مرفوض كتكرار', again.duplicate === true && again.source.id === upload.source.id);
const count = await query('select count(*)::int as n from sources where subject_id = $1', [subject.id]);
check('مفيش صف زيادة', count[0].n === 1, 'rows=' + count[0].n);

const sources = await listSources({ userId, subjectId: subject.id });
check('المحاضرة ظاهرة في المادة', sources.length === 1 && sources[0].title === 'محاضرة 1');

await client.close();
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} نجحوا`);
process.exit(failed.length ? 1 : 0);
