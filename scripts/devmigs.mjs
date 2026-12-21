import { PGlite } from '@electric-sql/pglite';
const db = new PGlite('./data/pg');
await db.waitReady;
const r = await db.query('select name from schema_migrations order by name');
console.log('applied:', r.rows.map(x => x.name.replace(/\.sql$/, '')).join(' '));
const t = await db.query("select count(*)::int n from information_schema.tables where table_schema='public'");
console.log('tables:', t.rows[0].n);
await db.close();
