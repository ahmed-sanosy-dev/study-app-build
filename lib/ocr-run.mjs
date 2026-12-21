// قراءة الصفحات الممسوحة على دفعات: بيفتح الملف، بيعرف عدد الصفحات، بيقرا الدفعة اللي
// بعد المؤشر، بيحفظ صفحة بصفحة، وبيرجّع المؤشر الجديد عشان يتنادى تاني.
// المؤشر عمود على المحاضرة (sources.ocr_cursor)، فالتقدم محفوظ حتى لو الدالة قطعت.
//
// قاعدة الوقت هنا مقصودة: الشغل كله ليه سقف داخلي أقل من maxDuration، والاستعلامات
// ليها statement_timeout قصير، عشان أي تعليق يرجّع خطأ نضيف ويسيب الاتصال بدل ما يقفله.
import { query } from './db.mjs';
import { getObject } from './storage.mjs';
import { openPdf, renderPage, ocrPage } from './ocr.js';
import { appendPages, setSourceStatus } from './repo.mjs';
import { runChain } from './models/chain.mjs';

export const OCR_CHUNK = Number(process.env.OCR_CHUNK || 5);
export const OCR_DEADLINE_MS = Number(process.env.OCR_DEADLINE_MS || 60000);
export const OCR_STATEMENT_TIMEOUT_MS = Number(process.env.OCR_STATEMENT_TIMEOUT_MS || 10000);
// الصفحة اللي محتاجة تمريرة تانية: ثقة tesseract واطية وفي نفس الوقت فيها حبر.
// صفحة فاضية ثقتها صفر كمان، بس الحبر هو اللي بيفرّق، فمش بنصرف حصة عليها.
export const OCR_LOW_CONFIDENCE = Number(process.env.OCR_LOW_CONFIDENCE || 65);
export const OCR_MIN_INK = Number(process.env.OCR_MIN_INK || 0.005);
// أقل عدد حروف يعتبر «نص مقروء». tesseract بيقول ثقة 95 على صفحة مليانة حبر
// وهو مش قاري حاجة، فالشرط التاني ده هو اللي بيمسك الحالة دي.
export const OCR_MIN_TEXT_CHARS = Number(process.env.OCR_MIN_TEXT_CHARS || 20);

// القرار في مكان واحد: صفحة فيها حبر، وثقتها واطية أو نصها فاضي/قليل، بتروح للتمريرة التانية.
export function pageNeedsSecondPass({ confidence, inkRatio, text }) {
  const ink = inkRatio === undefined || inkRatio === null ? 1 : Number(inkRatio);
  if (!(ink >= OCR_MIN_INK)) return false;
  const chars = String(text || '').replace(/\s+/g, '').length;
  return Number(confidence) < OCR_LOW_CONFIDENCE || chars < OCR_MIN_TEXT_CHARS;
}
export const OCR_SECOND_CHUNK = Number(process.env.OCR_SECOND_CHUNK || 3);

// بنحفظ الصفحات ومعاها ثقتها وحالتها: التمريرة التانية بتقرا من الحالة دي.
async function storeReadPages(sourceId, pages) {
  if (!pages.length) return;
  await appendPages({ sourceId, pages: pages.map((page) => ({ number: page.number, text: page.text })) });
  for (const page of pages) {
    const confidence = Number(page.confidence) || 0;
    const ink = page.inkRatio === undefined ? 1 : Number(page.inkRatio);
    const needsReview = pageNeedsSecondPass({ confidence, inkRatio: ink, text: page.text });
    await query(
      'update pages set ocr_confidence = $3, ocr_pass = 1, needs_review = $4 where source_id = $1 and number = $2',
      [sourceId, page.number, confidence, needsReview],
    );
  }
}

async function textPages(sourceId) {
  const rows = await query(
    'select count(*) filter (where length(trim(text)) >= 40)::int as with_text from pages where source_id = $1',
    [sourceId],
  );
  return rows[0]?.with_text || 0;
}

export async function runOcrChunk({ sourceId, chunk = OCR_CHUNK, scale, deadlineMs = OCR_DEADLINE_MS }) {
  const startedAt = Date.now();
  const left = () => deadlineMs - (Date.now() - startedAt);

  // سقف للاستعلامات جوه المعاملة الحالية بس، فمعاملة متعلقة بتتقفل بسرعة
  await query("select set_config('statement_timeout', $1, true)", [String(OCR_STATEMENT_TIMEOUT_MS)]);

  const rows = await query('select id, storage_path, status, page_count, ocr_cursor from sources where id = $1', [sourceId]);
  const source = rows[0];
  if (!source) return { ok: false, code: 'missing' };
  if (!source.storage_path) {
    await setSourceStatus({ sourceId, status: 'failed', pageCount: 0 });
    return { ok: false, code: 'no-file' };
  }

  let bytes;
  try {
    bytes = await getObject(source.storage_path);
  } catch (err) {
    await setSourceStatus({ sourceId, status: 'failed', pageCount: 0 });
    return { ok: false, code: 'storage', message: String(err && err.message) };
  }

  let doc;
  let total = 0;
  try {
    doc = openPdf(bytes);
    total = doc.countPages();
  } catch (err) {
    if (doc) doc.destroy();
    await setSourceStatus({ sourceId, status: 'failed', pageCount: 0 });
    return { ok: false, code: 'unreadable', message: String(err && err.message) };
  }

  // كل صفحة في الملف لازم يكون لها صف برقمها، عشان الأرقام تطابق المستند
  const existing = await query('select number from pages where source_id = $1 order by number', [sourceId]);
  const have = new Set(existing.map((row) => row.number));
  const missing = [];
  for (let n = 1; n <= total; n++) if (!have.has(n)) missing.push({ number: n, text: '' });
  if (missing.length) await appendPages({ sourceId, pages: missing });

  const cursor = Math.min(Math.max(source.ocr_cursor || 0, 0), total);
  if (cursor >= total) {
    const withText = await textPages(sourceId);
    const status = withText > 0 ? 'extracted' : 'ocr_needed';
    await setSourceStatus({ sourceId, status, pageCount: total });
    return { ok: true, pageCount: total, read: 0, remaining: 0, done: true, status, cursor: total, nextFrom: null };
  }

  const from = cursor + 1;
  const to = Math.min(cursor + Math.max(1, chunk), total);
  const done = [];
  let stopped = null;
  try {
    for (let number = from; number <= to; number++) {
      const remaining = left();
      if (remaining <= 0) {
        stopped = 'timeout';
        break;
      }
      const rendered = renderPage(doc, number, { scale });
      const out = await ocrPage(rendered.png, { timeoutMs: Math.min(remaining, 30000) });
      done.push({ number, text: out.text, confidence: out.confidence, angle: rendered.angle, inkRatio: rendered.inkRatio });
    }
  } catch (err) {
    doc.destroy();
    const timedOut = err && err.code === 'ETIMEDOUT';
    const last = done.length ? done[done.length - 1].number : cursor;
    if (done.length) {
      await storeReadPages(sourceId, done);
      await query('update sources set ocr_cursor = $2 where id = $1', [sourceId, last]);
    }
    await setSourceStatus({
      sourceId,
      status: timedOut ? (last > 0 ? 'extracting' : 'ocr_needed') : done.length ? 'extracting' : 'failed',
      pageCount: total,
    });
    return {
      ok: false,
      code: timedOut ? 'timeout' : 'unreadable',
      message: String(err && err.message),
      read: done.length,
      pageCount: total,
      cursor: last,
    };
  }
  doc.destroy();

  if (done.length) {
    await storeReadPages(sourceId, done);
  }

  const newCursor = done.length ? done[done.length - 1].number : cursor;
  if (done.length) await query('update sources set ocr_cursor = $2 where id = $1', [sourceId, newCursor]);

  const remaining = total - newCursor;
  let status;
  if (remaining === 0) status = (await textPages(sourceId)) > 0 ? 'extracted' : 'ocr_needed';
  else if (newCursor > 0) status = 'extracting';
  else status = 'ocr_needed';
  await setSourceStatus({ sourceId, status, pageCount: total });

  const result = {
    pageCount: total,
    cursor: newCursor,
    read: done.length,
    remaining,
    done: remaining === 0,
    status,
    nextFrom: remaining === 0 ? null : newCursor + 1,
    confidences: done.map((d) => d.confidence),
  };

  if (stopped) {
    return { ...result, ok: false, code: stopped, message: 'الوقت خلص قبل ما الدفعة تخلص' };
  }
  return { ok: true, ...result };
}

// ---------- التمريرة التانية للقراءة ----------
// الصفحات اللي tesseract طلعها بثقة واطية وفيها حبر بتروح لموديل من سلسلة القراءة.
// لو السلسلة خلصت: الصفحة بتفضل بنص التمريرة الأولى وبتتعلم «محتاجة مراجعة»،
// ومش بتتفضّى. والنتيجة بتتخزن صفحة بصفحة.
const SECOND_PASS_SYSTEM = [
  'انت بتقرا صفحة محاضرة عربية ممسوحة وبتنقل نصها زي ما هو.',
  'اكتب النص اللي في الصورة بالحرف، سطر بسطر، من غير شرح ولا تعليق ولا ترجمة.',
  'لو الصفحة مفيهاش نص خالص اكتب كلمة واحدة: فاضية',
].join('\n');

export async function runOcrSecondPass({ sourceId, chunk = OCR_SECOND_CHUNK, keys, deadlineMs = 180000 }) {
  const startedAt = Date.now();
  const rows = await query(
    `select number, text, ocr_confidence from pages
     where source_id = $1 and needs_review = true and coalesce(ocr_pass,0) < 2
     order by number limit $2`,
    [sourceId, Math.max(1, chunk)],
  );
  if (!rows.length) {
    const left = await query('select count(*)::int as n from pages where source_id = $1 and needs_review = true', [sourceId]);
    return { ok: true, done: true, empty: true, read: 0, remaining: Number(left[0]?.n) || 0 };
  }
  const sourceRows = await query('select storage_path from sources where id = $1', [sourceId]);
  const storagePath = sourceRows[0]?.storage_path;
  if (!storagePath) return { ok: false, code: 'no-file' };
  let bytes;
  try {
    bytes = await getObject(storagePath);
  } catch (err) {
    return { ok: false, code: 'storage', message: String(err && err.message) };
  }
  const doc = openPdf(bytes);
  const results = [];
  let paused = null;
  try {
    for (const row of rows) {
      if (Date.now() - startedAt > deadlineMs) break;
      const rendered = renderPage(doc, row.number, { scale: 2, deskew: true });
      const image = Buffer.from(rendered.png).toString('base64');
      const out = await runChain({
        purpose: 'ocr',
        request: {
          system: SECOND_PASS_SYSTEM,
          text: 'اقرا الصفحة دي.',
          images: [{ mime: 'image/png', data: image }],
          maxOutputTokens: 4096,
          temperature: 0,
        },
        tokensEstimate: 1500,
        interactive: false,
        sourceId,
        keys,
      });
      if (!out.ok) {
        if (out.exhausted) {
          paused = { resumeAt: out.resumeAt || null };
          break;
        }
        // مفيش تحسين ومش نفاد حصة: الصفحة بتفضل بنصها الأول وبتتعلم للمراجعة.
        await query('update pages set ocr_pass = 2, needs_review = true where source_id = $1 and number = $2', [sourceId, row.number]);
        results.push({ number: row.number, improved: false, reason: out.reason || 'failed' });
        continue;
      }
      const text = String(out.text || '').replace(/\s+/g, ' ').trim();
      const empty = !text || text === 'فاضية' || text.includes('مش موجود في المحاضرة');
      if (empty) {
        // الموديل بصّ على الصفحة وقال فاضية: لازم نسجل إنه هو اللي قراها.
        await query(
          'update pages set ocr_pass = 2, needs_review = true, ocr_model = $3 where source_id = $1 and number = $2',
          [sourceId, row.number, out.model || null],
        );
        results.push({ number: row.number, improved: false, reason: 'empty', model: out.model });
        continue;
      }
      const before = String(row.text || '').trim().length;
      await query(
        `update pages set text = $3, ocr_used = true, ocr_at = now(), ocr_pass = 2,
           ocr_model = $4, needs_review = false,
           ocr_confidence_first_pass = coalesce(ocr_confidence_first_pass, ocr_confidence),
           ocr_confidence = null
         where source_id = $1 and number = $2`,
        [sourceId, row.number, text, out.model],
      );
      results.push({ number: row.number, improved: true, model: out.model, before, after: text.length });
    }
  } finally {
    try {
      doc.destroy();
    } catch {}
  }
  const left = await query('select count(*)::int as n from pages where source_id = $1 and needs_review = true and coalesce(ocr_pass,0) < 2', [sourceId]);
  const remaining = Number(left[0]?.n) || 0;
  if (remaining === 0) {
    const withText = await textPages(sourceId);
    await setSourceStatus({ sourceId, status: withText > 0 ? 'extracted' : 'ocr_needed' });
  }
  return {
    ok: !paused,
    done: remaining === 0 && !paused,
    paused: !!paused,
    resumeAt: paused?.resumeAt || null,
    read: results.length,
    improved: results.filter((row) => row.improved).length,
    remaining,
    pages: results,
  };
}
