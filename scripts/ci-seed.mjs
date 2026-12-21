// بيانات القياس على الـCI: مستخدم + مادة + محاضرة 3 صفحات. idempotent.
import { query } from '../lib/db.mjs';
import { createUser } from '../lib/users.mjs';
import { bootstrapUser } from '../lib/bootstrap.mjs';

const email = (process.env.CHECK_EMAIL || 'ci@test.local').toLowerCase();
const password = process.env.CHECK_PASS || 'testtest12';
const first = async (sql, params = []) => (await query(sql, params))[0];

let userId = (await first('select id from local_users where email = $1', [email]))?.id;
if (!userId) userId = await createUser({ email, password, fullName: 'CI' });
await bootstrapUser({ userId, fullName: 'CI', email });

const teamId = (await first('select team_id from team_members where user_id = $1 limit 1', [userId])).team_id;
let subject = await first('select id from subjects where team_id = $1 and name = $2 limit 1', [teamId, 'CI']);
if (!subject) subject = await first("insert into subjects (team_id, owner_id, name) values ($1,$2,'CI') returning id", [teamId, userId]);

let source = await first('select id from sources where subject_id = $1 limit 1', [subject.id]);
if (!source) {
  source = await first(
    `insert into sources (subject_id, team_id, owner_id, scope, title, page_count, status)
     values ($1,$2,$3,'team','CI lecture',3,'extracted') returning id`,
    [subject.id, teamId, userId]
  );
  for (let n = 1; n <= 3; n++) {
    await query('insert into pages (source_id, number, text) values ($1,$2,$3)', [
      source.id,
      n,
      'صفحة ' + n + ' نص تجريبي للمحاضرة، القلب عضلة مجوفة بتضخ الدم لكل الجسم. '.repeat(2),
    ]);
  }
}
console.log(JSON.stringify({ email, password, sourceId: source.id }));
process.exit(0);
