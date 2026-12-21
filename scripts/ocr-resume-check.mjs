// إثبات المؤشر: دفعتين على المحاضرة الممسوحة، والتانية بتكمّل من غير تكرار.
import { query } from '../lib/db.mjs';
import { runOcrChunk } from '../lib/ocr-run.mjs';
import { closeWorker } from '../lib/ocr.js';

const id = process.argv[2];
const t0 = Date.now();
const first = await runOcrChunk({ sourceId: id, chunk: 3 });
console.log('first ', JSON.stringify(first), Date.now() - t0, 'ms');
const t1 = Date.now();
const second = await runOcrChunk({ sourceId: id, chunk: 3 });
console.log('second', JSON.stringify(second), Date.now() - t1, 'ms');
const rows = await query(
  "select count(*)::int as pages, count(*) filter (where length(trim(text)) >= 40)::int as with_text, count(distinct number)::int as distinct_numbers from pages where source_id = $1",
  [id],
);
console.log('db', JSON.stringify(rows[0]));
const src = await query('select status, page_count from sources where id = $1', [id]);
console.log('source', JSON.stringify(src[0]));
await closeWorker();
process.exit(0);
