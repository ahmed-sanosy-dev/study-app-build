// إثبات إن 0021 و0022 ينفعوا يتنفذوا على قاعدة فيها بيانات (زي الإنتاج):
// بنشغّلهم تاني بعد الزرع، ونتأكد إن مفيش خطأ وإن الأعمدة موجودة.
import fs from 'node:fs/promises';
import path from 'node:path';
import { query } from '../lib/db.mjs';

const FILES = ['0021_prod_features.sql', '0022_attempt_source.sql'];
const out = { reapply: 'start', files: [], columns: {}, ok: false };
try {
  for (const file of FILES) {
    const sql = await fs.readFile(path.join(process.cwd(), 'db', 'migrations', file), 'utf8');
    await query(sql);
    out.files.push(file);
  }
  const cols = await query(
    `select table_name, column_name from information_schema.columns
      where table_schema='public'
        and ((table_name='attempts' and column_name='source')
          or (table_name='study_sessions' and column_name='exam_id')
          or (table_name='profiles' and column_name='is_guest')
          or (table_name='plan_items' and column_name='page_from'))`,
  );
  for (const row of cols) out.columns[`${row.table_name}.${row.column_name}`] = true;
  const attempts = await query(`select count(*)::int as n from attempts where source = 'quiz'`);
  out.rowsWithDefault = attempts[0]?.n ?? null;
  out.ok = Object.keys(out.columns).length === 4;
  out.reapply = 'ok';
} catch (err) {
  out.reapply = 'failed';
  out.error = String(err.message || err).slice(0, 300);
}
console.log(JSON.stringify(out));
process.exit(out.ok ? 0 : 1);
