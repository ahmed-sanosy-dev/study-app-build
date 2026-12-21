// منطق الرفع في مكان واحد.
// المسار الأساسي: beginUpload (صف مبدئي + رابط موقّع) ← المتصفح بيرفع ← finishUpload (تحقق + تثبيت).
// saveUpload فاضل للاختبارات وللرفع القديم عن طريق السيرفر.
import crypto from 'node:crypto';
import { createSource, findByChecksum, getSourceForUpload } from './repo.mjs';
import { putObject, createSignedUpload, statObject } from './storage.mjs';
import { query } from './db.mjs';

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

function titleFrom(name) {
  return String(name || 'محاضرة').replace(/\.pdf$/i, '').slice(0, 200);
}

// الخطوة 1: بنسجل الصف ونطلع رابط رفع موقّع للمسار
export async function beginUpload({ userId, teamId, subject, fileName, size, checksum }) {
  if (!/\.pdf$/i.test(String(fileName || ''))) return { error: 'الملف لازم يكون PDF.' };
  if (!size || Number(size) <= 0) return { error: 'الملف فاضي.' };
  if (Number(size) > MAX_UPLOAD_BYTES) return { error: 'الملف أكبر من 50 ميجا.' };
  if (!checksum) return { error: 'بصمة الملف ناقصة.' };

  const existing = await findByChecksum({ subjectId: subject.id, checksum });
  if (existing) return { duplicate: true, source: existing };

  const source = await createSource({
    userId,
    teamId,
    subjectId: subject.id,
    title: titleFrom(fileName),
    scope: subject.scope,
    checksum,
    storagePath: null,
    status: 'uploaded',
    pageCount: 0,
  });
  const objectPath = teamId + '/' + source.id + '.pdf';
  const signed = await createSignedUpload(objectPath);
  return { duplicate: false, sourceId: source.id, objectPath, uploadUrl: signed.url, driver: signed.driver };
}

// الخطوة 2: بنتأكد إن الملف وصل على التخزين وبعدها بنثبت المسار
export async function finishUpload({ userId, sourceId, size }) {
  const source = await getSourceForUpload({ userId, sourceId });
  if (!source) return { error: 'المحاضرة مش موجودة.' };
  const objectPath = source.team_id + '/' + source.id + '.pdf';
  const stat = await statObject(objectPath);
  if (!stat) return { error: 'الملف مجاش على التخزين.' };
  if (Number(size) && stat.size !== Number(size)) return { error: 'حجم الملف على التخزين مش مطابق.' };
  await query('update sources set storage_path = $1 where id = $2', [objectPath, source.id]);
  return { ok: true, sourceId: source.id, objectPath, size: stat.size };
}

// المسار القديم: الرفع كله من السيرفر (بيستخدمه سكربت الاختبار ومسار التطوير)
export async function saveUpload({ userId, teamId, subject, file }) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checksum = crypto.createHash('sha256').update(bytes).digest('hex');
  const existing = await findByChecksum({ subjectId: subject.id, checksum });
  if (existing) return { duplicate: true, source: existing };

  const source = await createSource({
    userId,
    teamId,
    subjectId: subject.id,
    title: titleFrom(file.name),
    scope: subject.scope,
    checksum,
    storagePath: null,
    status: 'uploaded',
    pageCount: 0,
  });
  const objectPath = teamId + '/' + source.id + '.pdf';
  await putObject(objectPath, bytes, 'application/pdf');
  await query('update sources set storage_path = $1 where id = $2', [objectPath, source.id]);
  return { duplicate: false, source, objectPath };
}
