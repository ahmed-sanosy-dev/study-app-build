// اختبارات القبول على الستاك الجديد: رفع ← استخراج ← صفحات ← مكتبتين ← حذف متسلسل.
// بيمشي على السيرفر الحقيقي (HTTP) وعلى نفس دوال lib/ اللي الشاشات بتستخدمها.
// ملاحظة: PGlite بيسمح باتصال واحد، فالفحص بيفتح اتصال ويقفله قبل أي طلب HTTP.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => path.join(here, 'fixtures', name);
const APP = process.env.APP || 'http://127.0.0.1:3100';
const EMAIL = process.env.SEED_EMAIL || 'ahmed@example.com';
const PASSWORD = process.env.SEED_PASSWORD || 'study-app-2026';
const STORAGE = process.env.STORAGE_DIR || path.join(process.cwd(), 'data', 'storage');

const db = await import('../lib/db.mjs');
const repo = await import('../lib/repo.mjs');
const { deleteObject } = await import('../lib/storage.mjs');
const { verifyLogin } = await import('../lib/users.mjs');
const { query } = db;

const checks = [];
const check = (name, ok, extra = '') => {
  checks.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${extra ? ' :: ' + extra : ''}`);
};

async function dbDo(fn) {
  // السيرفر بيسيب اتصال مفتوح على PGlite، فبنحاول كذا مرة لو الاتصال اتقطع
  let lastError;
  for (let attempt = 0; attempt < 4; attempt++) {
    let client;
    try {
      client = await db.getClient();
      return await fn();
    } catch (err) {
      lastError = err;
      globalThis.__r0db.clientPromise = null;
      await new Promise((r) => setTimeout(r, 700));
    } finally {
      if (client) await client.close().catch(() => {});
    }
  }
  throw lastError;
}

// ---------- 1) تجهيز ----------
const seed = await dbDo(async () => {
  const userId = await verifyLogin({ email: EMAIL, password: PASSWORD });
  const teamRows = await query('select team_id from team_members where user_id = $1 limit 1', [userId]);
  const teamId = teamRows[0]?.team_id;
  const subjectRows = await query(
    "insert into subjects (team_id, owner_id, scope, name) values ($1,$2,'team',$3) returning id",
    [teamId, userId, 'مادة اختبار الاستخراج']
  );
  return { userId, teamId, subjectId: subjectRows[0]?.id };
});
const { userId, teamId } = seed;
const subjectId = seed.subjectId;
check('الحساب والفريق والمادة اتجهزوا', Boolean(userId && teamId && subjectId), 'user=' + userId);

// ---------- 2) HTTP: دخول ورفع واستخراج ----------
const login = await fetch(APP + '/api/auth/signin', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ email: EMAIL, password: PASSWORD }).toString(),
  redirect: 'manual',
});
const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
check('دخول بجلسة', Boolean(cookie), 'status=' + login.status);

async function upload(file) {
  const form = new FormData();
  form.append('subject_id', subjectId);
  form.append('file', new Blob([fs.readFileSync(fixture(file))], { type: 'application/pdf' }), file);
  const res = await fetch(APP + '/api/dev-upload', { method: 'POST', body: form, headers: { cookie } });
  return res.json();
}

async function extract(sourceId) {
  const res = await fetch(`${APP}/api/sources/${sourceId}/extract`, { method: 'POST', headers: { cookie } });
  return res.json();
}

const up100 = await upload('lecture-100.pdf');
check('رفع 100 صفحة', up100.ok === true && up100.duplicate === false, JSON.stringify(up100).slice(0, 120));
const file100 = path.join(STORAGE, up100.storagePath || '');
check('الملف وصل التخزين', fs.existsSync(file100), up100.storagePath);

const again = await upload('lecture-100.pdf');
check('نفس البصمة مش بتتخزن مرتين', again.duplicate === true && again.sourceId === up100.sourceId);

const ex100 = await extract(up100.sourceId);
check('الاستخراج رجّع 100 صفحة', ex100.ok === true && ex100.pageCount === 100, JSON.stringify(ex100).slice(0, 160));
check('حالة المحاضرة «اتقرأت»', ex100.status === 'extracted');

const upScan = await upload('scanned-lecture.pdf');
const exScan = await extract(upScan.sourceId);
check('الممسوح اتعلّم «محتاج OCR»', exScan.ok === true && exScan.status === 'ocr_needed', JSON.stringify(exScan).slice(0, 160));

const upBad = await upload('corrupt.pdf');
const exBad = await extract(upBad.sourceId);
check('التالف بيرجّع فشل مش انهيار', exBad.ok === false && exBad.code === 'unreadable', JSON.stringify(exBad).slice(0, 160));

// بنحفظ الحالة عشان المرحلة التانية تفحص القاعدة بعد ما السيرفر يتقفل
fs.writeFileSync('/tmp/e2e-state.json', JSON.stringify({ userId, teamId, subjectId, up100, upScan, upBad, ex100, exScan, exBad, file100 }));
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} نجحوا (HTTP)`);
process.exit(failed.length ? 1 : 0);
