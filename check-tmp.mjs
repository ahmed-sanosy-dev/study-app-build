import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5433/postgres' });
await c.connect();
const q = async (s, p=[]) => (await c.query(s, p)).rows;
const cmd = process.argv[2];
if (cmd === 'seed') {
  const email = process.argv[3];
  const id = (await q('select id from local_users where email=$1', [email]))[0].id;
  await q(`insert into subjects (team_id, name) select team_id, 'مادة اختبار' from team_members where user_id=$1 limit 1`, [id]);
  const sub = (await q("select id from subjects where name='مادة اختبار' order by created_at desc limit 1"))[0];
  await q(`insert into sources (subject_id, team_id, owner_id, scope, title) select $1::uuid, team_id, $2::uuid, 'team', 'محاضرة اختبار' from team_members where user_id=$2::uuid limit 1`, [sub.id, id]);
  console.log('seeded', id);
} else if (cmd === 'state') {
  const email = process.argv[3];
  const u = await q('select id from local_users where email=$1', [email]);
  const id = u[0]?.id || null;
  console.log(JSON.stringify({
    local_user: !!id,
    profile_rows: id ? (await q('select is_guest from profiles where id=$1', [id])).length : 0,
    sources: id ? (await q('select count(*)::int n from sources where owner_id=$1', [id]))[0].n : null,
  }));
} else if (cmd === 'guests') {
  const r = await q("select count(*)::int n from profiles where is_guest = true");
  const u = await q("select count(*)::int n from local_users where email like 'guest-%@guest.local'");
  console.log(JSON.stringify({ guest_profiles: r[0].n, guest_users: u[0].n }));
}
await c.end();
