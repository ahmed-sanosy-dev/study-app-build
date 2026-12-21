// تقرير الوقت: كام دقيقة مذاكرة في كل يوم، والمجموع، ومتوسط اليوم، وتوزيع المواد.
// المصدر جلسات المذاكرة الحقيقية (بداية ونهاية) — مش تقديرات.
import { query } from './db.mjs';

const DAYS = 14;

const minutesExpr = (alias) =>
  `greatest(0, extract(epoch from (coalesce(${alias}.finished_at, ${alias}.updated_at, ${alias}.started_at) - ${alias}.started_at)) / 60)`;

export async function timeReport({ userId, days = DAYS }) {
  const byDay = await query(
    `with d as (
       select generate_series(current_date - ($2::int - 1), current_date, interval '1 day')::date as day
     )
     select d.day::text as day,
            coalesce(sum(${minutesExpr('ss')}), 0)::int as minutes,
            count(ss.id)::int as sessions
       from d
       left join study_sessions ss
         on ss.owner_id = $1::uuid and ss.started_at::date = d.day
      group by d.day
      order by d.day`,
    [userId, days]
  );

  const allTime = await query(
    `select coalesce(sum(${minutesExpr('study_sessions')}), 0)::int as minutes_all,
            count(*)::int as sessions_all,
            count(distinct started_at::date)::int as active_days
       from study_sessions
      where owner_id = $1::uuid`,
    [userId]
  );
  const totals = allTime[0] || { minutes_all: 0, sessions_all: 0, active_days: 0 };

  const bySubject = await query(
    `select coalesce(sub.name, 'من غير مادة') as name,
            coalesce(sum(${minutesExpr('ss')}), 0)::int as minutes,
            count(ss.id)::int as sessions
       from study_sessions ss
       left join sources src on src.id = ss.source_id
       left join subjects sub on sub.id = src.subject_id
      where ss.owner_id = $1::uuid
      group by 1
      order by minutes desc
      limit 8`,
    [userId]
  );

  // المجاميع اليومية بتتحسب من نفس الأيام المعروضة، عشان الرقم اللي فوق يطابق اللي تحت.
  const minutesToday = byDay.length ? byDay[byDay.length - 1].minutes : 0;
  const minutesWeek = byDay.slice(-7).reduce((n, d) => n + d.minutes, 0);
  const activeDaysWindow = byDay.filter((d) => d.minutes > 0).length;
  const peak = byDay.reduce((m, d) => Math.max(m, d.minutes), 0);

  return {
    days,
    byDay: byDay.map((d) => ({ ...d, share: peak ? Math.round((d.minutes / peak) * 100) : 0 })),
    totals: {
      ...totals,
      minutes_today: minutesToday,
      minutes_week: minutesWeek,
      average_per_active_day: activeDaysWindow
        ? Math.round(byDay.reduce((n, d) => n + d.minutes, 0) / activeDaysWindow)
        : 0,
    },
    bySubject,
  };
}
