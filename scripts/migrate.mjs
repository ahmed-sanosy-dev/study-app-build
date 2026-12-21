// بيطبق ملفات الترحيل بالترتيب ويسجلها في schema_migrations
import fs from 'node:fs';
import path from 'node:path';
import { getClient, isSupabase } from '../lib/db.mjs';

const root = path.join(import.meta.dirname, '..');
const client = await getClient();

await client.query('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())');

const dirs = [];
if (!isSupabase()) dirs.push(path.join(root, 'db', 'local'));
dirs.push(path.join(root, 'db', 'migrations'));

const applied = new Set((await client.query('select name from schema_migrations')).rows.map((r) => r.name));
let count = 0;
for (const dir of dirs) {
  if (!fs.existsSync(dir)) continue;
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    if (process.env.MIGRATE_VERBOSE) console.log('applying', file);
    await client.exec(sql);
    await client.query('insert into schema_migrations (name) values ($1)', [file]);
    console.log('applied', file);
    count++;
  }
}

if (!isSupabase()) {
  await client.exec("do $$ begin if not exists (select 1 from pg_roles where rolname = 'app_user') then create role app_user; end if; end $$");
  await client.query('grant usage on schema public to app_user');
  await client.query('grant select, insert, update, delete on all tables in schema public to app_user');
  await client.query('grant usage, select on all sequences in schema public to app_user');
  await client.query('grant execute on all functions in schema public to app_user');
}

const tables = await client.query("select count(*)::int as n from information_schema.tables where table_schema = 'public'");
console.log('migrations applied: ' + count + ', tables in public: ' + tables.rows[0].n);
await client.close();
