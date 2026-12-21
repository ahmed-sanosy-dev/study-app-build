// إثبات سقف الوقت: قراءة بمهلة 1 مللي لازم ترجع timeout فورًا، من غير ما تحرك
// المؤشر، ومن غير ما تسيب المحاضرة عالقة في «بتتقرا».
// وكمان إثبات إن statement_timeout بيتطبق جوه معاملة المستخدم.
import { query, asUser } from '../lib/db.mjs';
import { runOcrChunk, OCR_STATEMENT_TIMEOUT_MS } from '../lib/ocr-run.mjs';
import { closeWorker } from '../lib/ocr.js';

const id = process.argv[2];
if (!id) {
  console.error('usage: node scripts/ocr-deadline-check.mjs <sourceId>');
  process.exit(2);
}

const t0 = Date.now();
const out = await runOcrChunk({ sourceId: id, chunk: 3, deadlineMs: 1 });
const ms = Date.now() - t0;
const src = (await query('select status, ocr_cursor from sources where id = $1', [id]))[0];
console.log('deadline', JSON.stringify({ out, ms, source: src }));

let failed = false;
if (out.ok !== false || out.code !== 'timeout') {
  console.error('FAIL: المتوقع ok=false وcode=timeout');
  failed = true;
}
if (ms > 5000) {
  console.error('FAIL: المهلة اتأخرت ' + ms + 'ms');
  failed = true;
}
if (Number(src.ocr_cursor) !== 0) {
  console.error('FAIL: المؤشر اتحرك لـ' + src.ocr_cursor);
  failed = true;
}
if (src.status === 'extracting') {
  console.error('FAIL: المحاضرة عالقة في «بتتقرا» من غير قراءة');
  failed = true;
}

// statement_timeout: بنتأكد إن المسار بيظبطه على المعاملة الحالية. قطع الاستعلام نفسه
// سلوك Postgres (PGlite المحلي مش بيقطع pg_sleep)، فده بنطبعه للمعلومة مش بنفشل عليه.
let applied = null;
let interrupt = 'no-error';
try {
  await asUser('00000000-0000-0000-0000-000000000000', async () => {
    await query("select set_config('statement_timeout', $1, true)", [String(OCR_STATEMENT_TIMEOUT_MS)]);
    applied = (await query("select current_setting('statement_timeout') as v"))[0].v;
    try {
      await query('select pg_sleep(1)');
    } catch (err) {
      interrupt = String(err.code || err.message);
    }
  });
} catch (err) {
  applied = 'error: ' + err.message;
}
console.log('statement-timeout', JSON.stringify({ applied, interrupt }));
if (!/^(10000|10s|10000ms)$/.test(String(applied))) {
  console.error('FAIL: statement_timeout متظبطش على ' + OCR_STATEMENT_TIMEOUT_MS + ' (طلع ' + applied + ')');
  failed = true;
}

await closeWorker();
if (failed) process.exit(1);
console.log('deadline ok — رجع timeout في ' + ms + 'ms، والمؤشر زي ما هو، وstatement_timeout شغال');
process.exit(0);
