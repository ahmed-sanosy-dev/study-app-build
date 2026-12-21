import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5433/postgres' });
await c.connect();
const uid = '9d107010-d97f-4780-8c0e-9316ac739a1b';
const q1 = `with d as (
       select generate_series(current_date - ($2::int - 1), current_date, interval '1 day')::date as day
     )
     select d.day::text as day,
            coalesce(sum(greatest(0, extract(epoch from (coalesce(ss.finished_at, ss.updated_at, ss.started_at) - ss.started_at)) / 60)), 0)::int as minutes,
            count(ss.id)::int as sessions
       from d
       left join study_sessions ss
         on ss.owner_id = $1::uuid and ss.started_at::date = d.day
      group by d.day
      order by d.day`;
try { const r = await c.query(q1, [uid, 14]); console.log('q1 OK', r.rows.length); } catch (e) { console.log('q1 ERR', e.message); }
await c.end();
