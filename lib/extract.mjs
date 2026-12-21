// تشغيل الاستخراج على محاضرة واحدة. النواة في lib/pdf.js، والملف ده بيربطها
// بالتخزين وقاعدة البيانات: قراءة الملف ← استخراج ← صفحات + chunks ← حالة المحاضرة.
import { query } from './db.mjs';
import { getObject } from './storage.mjs';
import { extractPdf } from './pdf.js';
import { replacePages, setSourceStatus } from './repo.mjs';

export async function extractSource({ sourceId }) {
  const rows = await query('select id, storage_path, status from sources where id = $1', [sourceId]);
  const source = rows[0];
  if (!source) return { ok: false, code: 'missing' };
  if (!source.storage_path) {
    await setSourceStatus({ sourceId, status: 'failed', pageCount: 0 });
    return { ok: false, code: 'no-file' };
  }

  await setSourceStatus({ sourceId, status: 'extracting' });

  let bytes;
  try {
    bytes = await getObject(source.storage_path);
  } catch (err) {
    await setSourceStatus({ sourceId, status: 'failed', pageCount: 0 });
    return { ok: false, code: 'storage', message: String(err && err.message) };
  }

  const result = await extractPdf(bytes);
  if (!result.ok) {
    // ملف تالف: حالة فشل، ومن غير صفحات نص فاضي
    await replacePages({ sourceId, pages: [] });
    await setSourceStatus({ sourceId, status: 'failed', pageCount: 0 });
    return { ok: false, code: result.code || 'unreadable', message: result.message };
  }

  const stored = await replacePages({ sourceId, pages: result.pages });
  await setSourceStatus({ sourceId, status: result.status === 'ocr_needed' ? 'ocr_needed' : 'extracted', pageCount: result.pageCount });
  const status = result.status === 'ocr_needed' ? 'ocr_needed' : 'extracted';
  return {
    ok: true,
    status,
    pageCount: result.pageCount,
    pagesStored: stored,
    textPages: result.textPages,
    emptyPages: result.emptyPages,
  };
}
