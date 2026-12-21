// جلسات مذاكرة حقيقية (بداية ونهاية) عشان تقرير الوقت يتحسب من داتا فعلية.
import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5433/postgres' });
await c.connect();
const uid = process.argv[2];
const src = (await c.query('select id from sources where owner_id=$1 limit 1', [uid])).rows[0].id;
const rows = [
  [0, 35, 'quiz', 'basic'],
  [1, 50, 'exam', null],
  [3, 25, 'flashcards', null],
  [5, 70, 'exam', null],
  [6, 40, 'quiz', 'advanced'],
  [9, 20, 'flashcards', null],
];
for (const [ago, mins, kind, level] of rows) {
  await c.query(
    `insert into study_sessions (source_id, owner_id, kind, status, level, started_at, finished_at, score)
     values ($1,$2,$3,'done',$6, now() - ($4||' days')::interval, now() - ($4||' days')::interval + ($5||' minutes')::interval, 0.7)`,
    [src, uid, kind, String(ago), String(mins), level]
  );
}
console.log('seeded', rows.length);
await c.end();
