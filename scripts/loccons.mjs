import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5434/postgres' });
await c.connect();
const r = await c.query(`select c.relname||'~'||co.conname||'~'||pg_get_constraintdef(co.oid) as row from pg_constraint co join pg_class c on c.oid=co.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' order by 1`);
console.log(r.rows.map((x) => x.row).join('@'));
await c.end();
