// بيانات محلية للتطوير: مستخدم واحد، فريق، ومادة
import { query, getClient } from '../lib/db.mjs';
import { createUser } from '../lib/users.mjs';

const email = process.env.SEED_EMAIL || 'ahmed@example.com';
const password = process.env.SEED_PASSWORD || 'study-app-2026';

const existing = await query('select id from local_users where email = $1', [email]);
let userId = existing[0]?.id;
if (!userId) {
  userId = await createUser({ email, password, fullName: 'أحمد' });
  console.log('user created', email);
} else {
  console.log('user exists', email);
}
const teams = await query('select id from teams where owner_id = $1', [userId]);
let teamId = teams[0]?.id;
if (!teamId) {
  const t = await query('insert into teams (name, owner_id) values ($1,$2) returning id', ['فريق أحمد', userId]);
  teamId = t[0].id;
  await query("insert into team_members (team_id, user_id, role) values ($1,$2,'owner')", [teamId, userId]);
  console.log('team created', teamId);
}
const subjects = await query('select id from subjects where team_id = $1 limit 1', [teamId]);
if (!subjects.length) {
  const s = await query("insert into subjects (team_id, owner_id, scope, name) values ($1,$2,'team',$3) returning id", [teamId, userId, 'كيمياء عضوية']);
  console.log('subject created', s[0].id);
}
const client = await getClient();
await client.close();
