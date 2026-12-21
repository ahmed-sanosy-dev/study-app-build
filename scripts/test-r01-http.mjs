// R0.1 — الجزء التاني: نفس المسار من بره، عبر HTTP، على سيرفر التطبيق الحقيقي.
// مفيش اتصال قاعدة بيانات من هنا: التطبيق هو اللي بيكلم قاعدة التطوير، فمفيش تعارض على السوكيت.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { startMockGotrue } from './mock-gotrue.mjs';

const DB_PORT = 5433;
const APP_PORT = 3100;
const AUTH_PORT = 54321;
const APP = `http://127.0.0.1:${APP_PORT}`;
const STORAGE = path.join(process.cwd(), 'data', 'storage-http');

const env = {
  ...process.env,
  DATABASE_URL: `postgres://postgres@127.0.0.1:${DB_PORT}/postgres`,
  PGSSLMODE: 'disable',
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${AUTH_PORT}`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'mock-anon-key',
  SESSION_SECRET: 'test-secret-r01',
  STORAGE_DIR: STORAGE,
  PG_POOL_MAX: '1',
};

process.env.SESSION_SECRET = env.SESSION_SECRET;
process.env.STORAGE_DIR = STORAGE;

fs.rmSync(STORAGE, { recursive: true, force: true });

const checks = [];
const check = (name, ok, extra = '') => {
  checks.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${extra ? ' :: ' + extra : ''}`);
};

// بنقيس الجاهزية باتصال Postgres حقيقي: فتح سوكيت خام بيسد المكان الوحيد عند PGlite
async function dbReady() {
  const { Client } = await import('pg');
  const c = new Client({ connectionString: env.DATABASE_URL, ssl: false, connectionTimeoutMillis: 3000 });
  try {
    await c.connect();
    await c.query('select 1');
    await c.end();
    return true;
  } catch {
    try {
      await c.end();
    } catch {}
    return false;
  }
}

async function waitFor(fn, ms) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

const children = [];
function run(cmd, args) {
  const child = spawn(cmd, args, { cwd: process.cwd(), env, stdio: ['ignore', 'ignore', 'inherit'] });
  children.push(child);
  return child;
}
const cleanup = () => children.forEach((c) => c.kill('SIGKILL'));

const auth = await startMockGotrue(AUTH_PORT);
console.log('mock gotrue up');

// الترحيلات بتتطبق جوه العملية دي على نفس مجلد PGlite، وبعدها نقفل قبل ما سوكيت التطوير يفتح،
// عشان سيرفر PGlite بيخدم اتصال واحد بس: التطبيق لازم يكون أول عميل.
{
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite(process.env.PGLITE_DIR || path.join(process.cwd(), 'data', 'pg'));
  await db.waitReady;
  for (const dir of ['db/local', 'db/migrations']) {
    for (const file of fs.readdirSync(path.join(process.cwd(), dir)).filter((f) => f.endsWith('.sql')).sort()) {
      await db.exec(fs.readFileSync(path.join(process.cwd(), dir, file), 'utf8'));
    }
  }
  await db.close();
}

run('node', ['scripts/dev-db.mjs']);
await new Promise((r) => setTimeout(r, 7000));

run('npm', ['run', 'dev']);
if (!(await waitFor(async () => (await fetch(APP + '/login').then((r) => r.status).catch(() => 0)) === 200, 90000))) {
  console.log('app did not start');
  cleanup();
  process.exit(1);
}

const EMAIL = 'ui@test.local';
const PASSWORD = 'study-app-2026';

// 1) تسجيل حساب من الفورم
const signup = await fetch(APP + '/api/auth/signup', {
  method: 'POST',
  body: new URLSearchParams({ email: EMAIL, password: PASSWORD, full_name: 'واجهة' }),
  redirect: 'manual',
});
const cookies = signup.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
check('تسجيل حساب من الفورم عمل جلسة', signup.status === 303 && /auth-token/.test(cookies), 'status=' + signup.status);

// 2) صفحة المواد بكوكي الجلسة
const home = await fetch(APP + '/', { headers: { cookie: cookies } });
const homeHtml = await home.text();
check('صفحة المواد بتفتح بجلسة حقيقية', home.status === 200 && homeHtml.includes('المواد'), 'status=' + home.status);

// 3) من غير جلسة
const anon = await fetch(APP + '/', { redirect: 'manual' });
check('من غير جلسة بيحول على الدخول', anon.status === 307 || anon.status === 303, 'status=' + anon.status);

// 4) كلمة سر غلط
const bad = await fetch(APP + '/api/auth/signin', {
  method: 'POST',
  body: new URLSearchParams({ email: EMAIL, password: 'nope-nope-1' }),
  redirect: 'manual',
});
check('كلمة سر غلط بترجع لصفحة الدخول بخطأ', bad.status === 303 && String(bad.headers.get('location')).includes('error=1'));

// 5) دخول صحيح
const good = await fetch(APP + '/api/auth/signin', {
  method: 'POST',
  body: new URLSearchParams({ email: EMAIL, password: PASSWORD }),
  redirect: 'manual',
});
check('دخول صحيح بيوصل للمواد', good.status === 303 && new URL(good.headers.get('location')).pathname === '/');

// 6) الرفع الموقّع عبر HTTP
const { createSignedUpload } = await import('../lib/storage.mjs');
const objectPath = '11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222.pdf';
const signed = await createSignedUpload(objectPath);
const pdf = fs.readFileSync(path.join(process.cwd(), 'test-fixtures', 'lecture.pdf'));

const put = await fetch(APP + signed.url, { method: 'PUT', body: pdf, headers: { 'content-type': 'application/pdf' } });
check('PUT على الرابط الموقّع نجح', put.ok, 'status=' + put.status);

const onDisk = path.join(STORAGE, objectPath);
check('الملف وصل على التخزين بنفس الحجم', fs.existsSync(onDisk) && fs.statSync(onDisk).size === pdf.length);

const forged = await fetch(APP + signed.url.replace(/token=[^&]+/, 'token=bogus'), { method: 'PUT', body: pdf });
check('توكن مزيف مرفوض', forged.status === 403, 'status=' + forged.status);

const badPath = await fetch(APP + signed.url.replace(encodeURIComponent(objectPath), '..%2F..%2Fetc%2Fpasswd'), { method: 'PUT', body: pdf });
check('مسار غلط مرفوض', badPath.status === 400 || badPath.status === 403, 'status=' + badPath.status);

const passed = checks.filter((c) => c.ok).length;
console.log(`\n${passed}/${checks.length} passed`);
cleanup();
await auth.close();
process.exit(passed === checks.length ? 0 : 1);
