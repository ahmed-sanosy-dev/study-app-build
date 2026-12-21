// إثبات R0 على قاعدة Postgres حقيقية: الترحيلات + المكتبتين + الأدوار التلاتة
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r0-'));
process.env.PGLITE_DIR = path.join(tmp, 'pg');
delete process.env.DATABASE_URL;

const { getClient, asUser, query } = await import('../lib/db.mjs');

const checks = [];
const check = (name, ok, extra = '') => {
  checks.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${extra ? ' :: ' + extra : ''}`);
};

const client = await getClient();
const root = path.join(import.meta.dirname, '..');
for (const dir of ['db/local', 'db/migrations']) {
  for (const file of fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.sql')).sort()) {
    await client.exec(fs.readFileSync(path.join(root, dir, file), 'utf8'));
  }
}
await client.exec("do $$ begin if not exists (select 1 from pg_roles where rolname = 'app_user') then create role app_user; end if; end $$");
await client.query('grant usage on schema public to app_user');
await client.query('grant select, insert, update, delete on all tables in schema public to app_user');
await client.query('grant usage, select on all sequences in schema public to app_user');
await client.query('grant execute on all functions in schema public to app_user');

const tables = await query("select table_name from information_schema.tables where table_schema='public' order by 1");
check('21 جدول اتعملوا', tables.length >= 21, 'tables=' + tables.length);

const rls = await query("select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relrowsecurity");
check('RLS مفعّلة على كل الجداول', rls[0].n >= 21, 'rls=' + rls[0].n);

const ids = {
  ahmed: '11111111-1111-1111-1111-111111111111',
  sara: '22222222-2222-2222-2222-222222222222',
  omar: '33333333-3333-3333-3333-333333333333',
  team: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
};
for (const [name, id] of Object.entries(ids)) {
  if (name === 'team') continue;
  await query('insert into profiles (id, full_name) values ($1,$2)', [id, name]);
}
await query('insert into teams (id, name, owner_id) values ($1,$2,$3)', [ids.team, 'فريق أحمد', ids.ahmed]);
await query("insert into team_members (team_id,user_id,role) values ($1,$2,'owner'),($1,$3,'editor')", [ids.team, ids.ahmed, ids.sara]);

async function asAppUser(userId, fn) {
  await client.query('set role app_user');
  try {
    return await asUser(userId, fn);
  } finally {
    await client.query('reset role');
  }
}

const sharedId = await asAppUser(ids.ahmed, async () => {
  const rows = await query("insert into subjects (team_id, owner_id, scope, name) values ($1,$2,'team','كيمياء عضوية') returning id", [ids.team, ids.ahmed]);
  return rows[0].id;
});
const privateId = await asAppUser(ids.ahmed, async () => {
  const rows = await query("insert into subjects (team_id, owner_id, scope, name) values ($1,$2,'private','مراجعة خاصة') returning id", [ids.team, ids.ahmed]);
  return rows[0].id;
});
check('أحمد عمل مادتين (مشتركة وخاصة)', Boolean(sharedId && privateId));

const saraSees = await asAppUser(ids.sara, async () => (await query('select name from subjects order by name')).map((r) => r.name));
check('سارة بتشوف مادة الفريق', saraSees.includes('كيمياء عضوية'), JSON.stringify(saraSees));
check('سارة مش بتشوف مادة أحمد الخاصة', !saraSees.includes('مراجعة خاصة'));

const omarSees = await asAppUser(ids.omar, async () => (await query('select name from subjects')).length);
check('اللي مش في الفريق مش بيشوف حاجة', omarSees === 0, 'rows=' + omarSees);

const omarInsert = await asAppUser(ids.omar, async () => {
  try {
    await query("insert into subjects (team_id, owner_id, scope, name) values ($1,$2,'team','تسلل')", [ids.team, ids.omar]);
    return 'inserted';
  } catch {
    return 'denied';
  }
});
check('اللي مش في الفريق مش بيقدر يكتب', omarInsert === 'denied', omarInsert);

const viewer = '44444444-4444-4444-4444-444444444444';
await query('insert into profiles (id, full_name) values ($1,$2)', [viewer, 'viewer']);
await query("insert into team_members (team_id,user_id,role) values ($1,$2,'viewer')", [ids.team, viewer]);
const viewerWrite = await asAppUser(viewer, async () => {
  try {
    await query("insert into subjects (team_id, owner_id, scope, name) values ($1,$2,'team','من مشاهد')", [ids.team, viewer]);
    return 'inserted';
  } catch {
    return 'denied';
  }
});
check('المشاهد بيقرا ومش بيكتب', viewerWrite === 'denied', viewerWrite);
const viewerRead = await asAppUser(viewer, async () => (await query('select name from subjects')).length);
check('المشاهد بيشوف مواد الفريق', viewerRead === 1, 'rows=' + viewerRead);

const promote = await asAppUser(ids.sara, async () => {
  const rows = await query("update subjects set scope='team' where id=$1 returning id", [privateId]);
  return rows.length;
});
const afterPromote = await asAppUser(ids.ahmed, async () => (await query('select scope from subjects where id=$1', [privateId]))[0].scope);
check('سارة مش بتقدر تحول مادة أحمد الخاصة للفريق', promote === 0 && afterPromote === 'private', 'rows=' + promote + ' scope=' + afterPromote);

await asAppUser(ids.sara, async () => {
  await query("insert into study_sessions (source_id, owner_id, kind) values (null,$1,'quiz')", [ids.sara]);
});
const ahmedSessions = await asAppUser(ids.ahmed, async () => (await query('select count(*)::int as n from study_sessions'))[0].n);
check('جلسات سارة مش ظاهرة لأحمد', ahmedSessions === 0, 'rows=' + ahmedSessions);

const usageHidden = await asAppUser(ids.sara, async () => (await query('select count(*)::int as n from usage_log'))[0].n);
check('سجل الاستخدام مش مكشوف', usageHidden === 0, 'rows=' + usageHidden);

await client.close();
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} نجحوا`);
process.exit(failed.length ? 1 : 0);
