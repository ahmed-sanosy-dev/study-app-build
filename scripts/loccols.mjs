import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5434/postgres' });
await c.connect();
const r = await c.query(`select table_name||'~'||column_name||'~'||data_type||'~'||is_nullable||'~'||coalesce(column_default,'-') as row from information_schema.columns where table_schema='public' and table_name in ('artifacts','model_events','model_usage','pages','plan_items','profiles','sources','study_sessions','weak_points') order by table_name, ordinal_position`);
console.log(r.rows.map(x => x.row).join('@'));
await c.end();
