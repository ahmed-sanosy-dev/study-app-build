// بصمة سكيما محلية بنفس صيغة الاستعلام اللي اتشغّل على الإنتاج.
import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5434/postgres' });
await c.connect();
const q = async (s) => (await c.query(s)).rows;

const cols = await q(`
  select string_agg(t||'='||left(sig,8),' ' order by t) as s from (
    select table_name as t,
           md5(string_agg(column_name||':'||data_type||':'||is_nullable||':'||coalesce(column_default,''),'|' order by ordinal_position)) as sig
      from information_schema.columns where table_schema='public' group by table_name) q`);

const cons = await q(`
  select string_agg(t||'='||left(sig,8),' ' order by t) as s from (
    select c.relname as t,
           md5(string_agg(co.conname||':'||pg_get_constraintdef(co.oid),'|' order by co.conname)) as sig
      from pg_constraint co join pg_class c on c.oid=co.conrelid join pg_namespace n on n.oid=c.relnamespace
     where n.nspname='public' group by c.relname) q`);

const idx = await q(`
  select string_agg(t||'='||left(sig,8),' ' order by t) as s from (
    select tablename as t, md5(string_agg(indexname||':'||indexdef,'|' order by indexname)) as sig
      from pg_indexes where schemaname='public' group by tablename) q`);

const fns = await q(`
  select coalesce(string_agg(proname||'='||left(md5(pg_get_functiondef(p.oid)),8),' ' order by proname),'') as s
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'`);

console.log(JSON.stringify({ cols: cols[0].s, cons: cons[0].s, idx: idx[0].s, fns: fns[0].s }));
await c.end();
