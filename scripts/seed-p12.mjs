// بيانات اختبار حقيقية للمرحلة 12: مادة بمحاضرتين وصفحاتهم ونصوصهم، وامتحان قريب.
import pg from 'pg';
const email = process.argv[2];
const daysAhead = Number(process.argv[3] || 3);
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5433/postgres' });
await c.connect();
const q = async (s, p = []) => (await c.query(s, p)).rows;

const user = (await q('select id from local_users where email=$1', [email]))[0];
if (!user) { console.log(JSON.stringify({ error: 'no user' })); process.exit(1); }
const id = user.id;
const team = (await q('select team_id from team_members where user_id=$1 limit 1', [id]))[0];
if (!team) { console.log(JSON.stringify({ error: 'no team' })); process.exit(1); }

const sub = (await q(`insert into subjects (team_id, owner_id, name) values ($1,$2,'فسيولوجي') returning id`, [team.team_id, id]))[0];
const mkSource = async (title, pages) => {
  const s = (await q(
    `insert into sources (subject_id, team_id, owner_id, scope, title, page_count, status)
     values ($1,$2,$3,'team',$4,$5,'extracted') returning id`,
    [sub.id, team.team_id, id, title, pages.length]
  ))[0];
  for (const p of pages) {
    const page = (await q('insert into pages (source_id, number, text) values ($1,$2,$3) returning id', [s.id, p.n, p.text]))[0];
    await q('insert into chunks (page_id, text) values ($1,$2)', [page.id, p.text]);
  }
  return s.id;
};

const a = await mkSource('محاضرة 1 — القلب', [
  { n: 1, text: 'القلب عضلة مجوفة بتضخ الدم لكل الجسم. الأذين الأيمن بيستقبل الدم الوريدي.' },
  { n: 2, text: 'البطين الأيسر أقوى حجرة في القلب لأنه بيضخ الدم للدورة الكبيرة.' },
  { n: 3, text: 'الصمام الميترالي بين الأذين الأيسر والبطين الأيسر، وبيمنع رجوع الدم.' },
]);
const b = await mkSource('محاضرة 2 — التنفس', [
  { n: 1, text: 'الحويصلات الهوائية مكان تبادل الغازات بين الأكسجين والدم.' },
  { n: 2, text: 'الحجاب الحاجز عضلة أساسية في الشهيق، وبتنزل لتحت وقت الشهيق.' },
  { n: 3, text: 'معدل التنفس الطبيعي للبالغ من 12 لـ20 مرة في الدقيقة.' },
]);

const examDate = new Date(Date.now() + daysAhead * 86400000);
const dateStr = `${examDate.getFullYear()}-${String(examDate.getMonth() + 1).padStart(2, '0')}-${String(examDate.getDate()).padStart(2, '0')}`;
await q(
  `insert into exams (owner_id, subject_id, label, kind, date) values ($1,$2,'ميدتيرم','final',$3::date)`,
  [id, sub.id, dateStr]
);
console.log(JSON.stringify({ user: id, subject: sub.id, sources: [a, b], examDate: dateStr }));
await c.end();
