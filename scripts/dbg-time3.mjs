import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5433/postgres' });
await c.connect();
const uid = '9d107010-d97f-4780-8c0e-9316ac739a1b';
const totals = `select
       coalesce(sum(greatest(0, extract(epoch from (coalesce(finished_at, updated_at, started_at) - started_at)) / 60)), 0)::int as minutes_all,
       coalesce(sum(case when started_at >= current_date then greatest(0, extract(epoch from (coalesce(finished_at, updated_at, started_at) - started_at)) / 60)) else 0 end), 0)::int as minutes_today,
       coalesce(sum(case when started_at >= current_date - 6 then greatest(0, extract(epoch from (coalesce(finished_at, updated_at, started_at) - started_at)) / 60)) else 0 end), 0)::int as minutes_week,
       count(*)::int as sessions_all,
       count(distinct started_at::date)::int as active_days
     from study_sessions
     where owner_id = $1::uuid`;
const bySubject = `select coalesce(sub.name, 'من غير مادة') as name,
            coalesce(sum(greatest(0, extract(epoch from (coalesce(ss.finished_at, ss.updated_at, ss.started_at) - ss.started_at)) / 60)), 0)::int as minutes,
            count(ss.id)::int as sessions
       from study_sessions ss
       left join sources src on src.id = ss.source_id
       left join subjects sub on sub.id = src.subject_id
      where ss.owner_id = $1::uuid
      group by 1
      order by minutes desc
      limit 8`;
for (const [n, sql] of [['totals', totals], ['bySubject', bySubject]]) {
  try { const r = await c.query(sql, [uid]); console.log(n, 'OK', JSON.stringify(r.rows).slice(0, 200)); }
  catch (e) { console.log(n, 'ERR', e.message); }
}
await c.end();
