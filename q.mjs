import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5434/postgres' });
await c.connect();
const r = await c.query("select contype, count(*)::int n from pg_constraint co join pg_namespace n on n.oid=co.connamespace where n.nspname='public' group by 1 order by 1");
console.log(JSON.stringify(r.rows));
const b = await c.query("select conname from pg_constraint where conname in ('books_pkey','sources_status_check','plans_exam_id_fkey')");
console.log(JSON.stringify(b.rows));
await c.end();
