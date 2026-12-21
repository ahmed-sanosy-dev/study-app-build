// التخزين: محليًا على القرص، وفي الإنتاج Supabase Storage بنفس الواجهة.
// المسار {team_id}/{source_id}.pdf زي الخطة.
// الرفع في الإنتاج مباشر من المتصفح لـStorage برابط موقّع، فمش بيعدي على الفانكشن.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const localRoot = process.env.STORAGE_DIR || path.join(process.cwd(), 'data', 'storage');

function bucket() {
  return process.env.SUPABASE_BUCKET || 'lectures';
}

function supabaseBase() {
  return String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
}

export function storageDriver() {
  return process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? 'supabase' : 'local';
}

function secret() {
  return process.env.SESSION_SECRET || 'dev-secret-change-me';
}

// ---- رفع مباشر ----

// رابط رفع موقّع: المتصفح بيرفع عليه الملف بنفسه
export async function createSignedUpload(objectPath) {
  if (storageDriver() === 'supabase') {
    const res = await fetch(`${supabaseBase()}/storage/v1/object/upload/sign/${bucket()}/${objectPath}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        'content-type': 'application/json',
        'x-upsert': 'true',
      },
      body: JSON.stringify({ expiresIn: 600 }),
    });
    if (!res.ok) throw new Error('توليد رابط الرفع فشل: ' + res.status);
    const data = await res.json();
    const signed = data.url && data.url.startsWith('http') ? data.url : `${supabaseBase()}/storage/v1${data.url}`;
    return { url: signed, driver: 'supabase' };
  }

  const expiresAt = Date.now() + 10 * 60 * 1000;
  const token = signUpload(objectPath, expiresAt);
  return {
    url: `/api/storage/put?path=${encodeURIComponent(objectPath)}&exp=${expiresAt}&token=${token}`,
    driver: 'local',
  };
}

export function signUpload(objectPath, expiresAt) {
  return crypto.createHmac('sha256', secret()).update(objectPath + ':' + expiresAt).digest('base64url');
}

export function verifySignedUpload({ objectPath, expiresAt, token }) {
  if (!objectPath || !token || !expiresAt) return false;
  if (Number(expiresAt) < Date.now()) return false;
  const expected = signUpload(objectPath, expiresAt);
  if (token.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

// حجم الملف على التخزين (عشان نتأكد إن الرفع وصل فعلًا)
export async function statObject(objectPath) {
  if (storageDriver() === 'supabase') {
    const res = await fetch(`${supabaseBase()}/storage/v1/object/${bucket()}/${objectPath}`, {
      method: 'HEAD',
      headers: { authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` },
    });
    if (!res.ok) return null;
    return { size: Number(res.headers.get('content-length') || 0) };
  }
  const full = path.join(localRoot, objectPath);
  if (!fs.existsSync(full)) return null;
  return { size: fs.statSync(full).size };
}

// ---- قراءة وكتابة من السيرفر (للاختبارات والاستخراج بعد كده) ----

export async function putObject(objectPath, bytes, contentType = 'application/pdf') {
  if (storageDriver() === 'supabase') {
    const res = await fetch(`${supabaseBase()}/storage/v1/object/${bucket()}/${objectPath}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        'content-type': contentType,
        'x-upsert': 'true',
      },
      body: bytes,
    });
    if (!res.ok) throw new Error('رفع الملف على التخزين فشل: ' + res.status);
    return objectPath;
  }
  const full = path.join(localRoot, objectPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, bytes);
  return objectPath;
}

export async function getObject(objectPath) {
  if (storageDriver() === 'supabase') {
    const res = await fetch(`${supabaseBase()}/storage/v1/object/${bucket()}/${objectPath}`, {
      headers: { authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` },
    });
    if (!res.ok) throw new Error('قراءة الملف فشلت: ' + res.status);
    return new Uint8Array(await res.arrayBuffer());
  }
  return new Uint8Array(fs.readFileSync(path.join(localRoot, objectPath)));
}

export async function signedUrl(objectPath, seconds = 60) {
  if (storageDriver() === 'supabase') {
    const res = await fetch(`${supabaseBase()}/storage/v1/object/sign/${bucket()}/${objectPath}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: seconds }),
    });
    if (!res.ok) throw new Error('توليد رابط القراءة فشل: ' + res.status);
    const data = await res.json();
    return supabaseBase() + '/storage/v1' + data.signedURL;
  }
  return '/api/file/' + objectPath;
}

// ---- مسح ----

// مسح الملف من التخزين (بيتنادى بس لما آخر صف بيشاور عليه يتمسح)
export async function deleteObject(objectPath) {
  if (!objectPath) return false;
  if (storageDriver() === 'supabase') {
    const res = await fetch(`${supabaseBase()}/storage/v1/object/${bucket()}/${objectPath}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` },
    });
    if (!res.ok && res.status !== 404) throw new Error('مسح الملف من التخزين فشل: ' + res.status);
    return true;
  }
  const full = path.join(localRoot, objectPath);
  if (fs.existsSync(full)) fs.rmSync(full);
  return true;
}
