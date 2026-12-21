import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5433/postgres' });
await c.connect();
const uid = '9d107010-d97f-4780-8c0e-9316ac739a1b';
const variants = {
  v1: `with d as (select generate_series(current_date - ($2::int - 1), current_date, interval '1 day')::date as day)
       select d.day::text as day, count(ss.id)::int as sessions
         from d left join study_sessions ss on ss.owner_id = $1::uuid and ss.started_at::date = d.day
        group by d.day order by d.day`,
  v2: `with d as (select generate_series((current_date - ($2::int - 1))::date, current_date::date, '1 day'::interval)::date as day)
       select d.day::text as day, count(ss.id)::int as sessions
         from d left join study_sessions ss on ss.owner_id = $1::uuid and ss.started_at::date = d.day
        group by d.day order by d.day`,
  v3: `select coalesce(sum(greatest(0, extract(epoch from (coalesce(finished_at, updated_at, started_at) - started_at)) / 60)), 0)::int as minutes_all,
              count(distinct started_at::date)::int as active_days
         from study_sessions where owner_id = $1::uuid`,
  v4: `select coalesce(sum(case when started_at >= current_date then 1 else 0 end), 0)::int as today_sessions from study_sessions where owner_id = $1::uuid`,
};
for (const [name, sql] of Object.entries(variants)) {
  try {
    const r = await c.query(sql, name === 'v3' || name === 'v4' ? [uid] : [uid, 14]);
    console.log(name, 'OK', JSON.stringify(r.rows).slice(0, 200));
  } catch (e) {
    console.log(name, 'ERR', e.message);
  }
}
await c.end();
