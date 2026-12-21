// مستخدم تاني بامتحان بكرة و100 صفحة، عشان مسار «مش هتلحق» في خطة الإنقاذ.
import pg from 'pg';
const email = process.argv[2];
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5433/postgres' });
await c.connect();
const q = async (s, p = []) => (await c.query(s, p)).rows;
const id = (await q('select id from local_users where email=$1', [email]))[0].id;
const team = (await q('select team_id from team_members where user_id=$1 limit 1', [id]))[0].team_id;
const sub = (await q(`insert into subjects (team_id, owner_id, name) values ($1,$2,'تشريح') returning id`, [team, id]))[0];
const src = (await q(
  `insert into sources (subject_id, team_id, owner_id, scope, title, page_count, status)
   values ($1,$2,$3,'team','كتاب التشريح',100,'extracted') returning id`,
  [sub.id, team, id]
))[0];
for (let n = 1; n <= 100; n += 1) {
  const page = (await q('insert into pages (source_id, number, text) values ($1,$2,$3) returning id', [src.id, n, `صفحة ${n} في التشريح: العضلات والأعصاب والأوعية.`]))[0];
  await q('insert into chunks (page_id, text) values ($1,$2)', [page.id, `صفحة ${n}: العضلات والأعصاب والأوعية.`]);
}
const d = new Date(Date.now() + 86400000);
const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
await q(`insert into exams (owner_id, subject_id, label, kind, date) values ($1,$2,'فاينل','final',$3::date)`, [id, sub.id, dateStr]);
console.log(JSON.stringify({ user: id, subject: sub.id, source: src.id, examDate: dateStr }));
await c.end();
