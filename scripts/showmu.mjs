import { getClient } from '../lib/db.mjs';
const c = await getClient();
console.log((await c.query("select conname, pg_get_constraintdef(oid) d from pg_constraint where conrelid='public.model_usage'::regclass")).rows);
console.log((await c.query("select column_name from information_schema.columns where table_name='model_usage' order by 1")).rows.map(r=>r.column_name).join(','));
await c.close();
