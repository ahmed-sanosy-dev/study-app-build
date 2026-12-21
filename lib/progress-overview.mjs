// نظرة عامة على التقدم: إتقان، نقاط ضعف، توصيات — كلها من محاولات المستخدم الحقيقية.
import { query } from './db.mjs';

export async function progressOverview({ userId, teamId }) {
  const totalsRows = await query(
    `select
       (select count(*)::int from sources s
          where s.team_id = $1::uuid and (s.scope = 'team' or s.owner_id = $2::uuid)) as lectures,
       (select coalesce(sum(s.page_count), 0)::int from sources s
          where s.team_id = $1::uuid and (s.scope = 'team' or s.owner_id = $2::uuid)) as pages,
       (select count(*)::int from attempts a where a.owner_id = $2::uuid) as attempts,
       (select count(*)::int from attempts a where a.owner_id = $2::uuid and a.correct) as correct,
       (select count(*)::int from weak_points w where w.owner_id = $2::uuid and w.state <> 'known') as weak,
       (select count(*)::int from weak_points w where w.owner_id = $2::uuid and w.state <> 'known' and w.due_at is not null and w.due_at <= now()) as due`,
    [teamId, userId]
  );
  const totals = totalsRows[0] || { lectures: 0, pages: 0, attempts: 0, correct: 0, weak: 0, due: 0 };
  const mastery = totals.attempts > 0 ? Math.round((totals.correct / totals.attempts) * 100) : null;

  const subjects = await query(
    `select sub.id, sub.name,
       (select count(*)::int from sources src where src.subject_id = sub.id and (src.scope = 'team' or src.owner_id = $2::uuid)) as lectures,
       (select coalesce(sum(src.page_count), 0)::int from sources src where src.subject_id = sub.id and (src.scope = 'team' or src.owner_id = $2::uuid)) as pages,
       (select count(*)::int from attempts a
          join study_sessions ss on ss.id = a.session_id
          join sources src on src.id = ss.source_id
         where a.owner_id = $2::uuid and src.subject_id = sub.id) as attempts,
       (select count(*)::int from attempts a
          join study_sessions ss on ss.id = a.session_id
          join sources src on src.id = ss.source_id
         where a.owner_id = $2::uuid and a.correct and src.subject_id = sub.id) as correct
     from subjects sub
     where sub.team_id = $1::uuid and (sub.scope = 'team' or sub.owner_id = $2::uuid)
     order by sub.name`,
    [teamId, userId]
  );

  const weakPoints = await query(
    `select w.page_number, w.misses, w.state, w.due_at, src.title as source_title, src.id as source_id
       from weak_points w
       join sources src on src.id = w.source_id
      where w.owner_id = $1::uuid and w.state <> 'known'
      order by (w.due_at is null), w.due_at asc, w.misses desc
      limit 12`,
    [userId]
  );

  const untouched = await query(
    `select src.id, src.title, src.page_count
       from sources src
      where src.team_id = $1::uuid and (src.scope = 'team' or src.owner_id = $2::uuid)
        and not exists (select 1 from attempts a
                          join study_sessions ss on ss.id = a.session_id
                         where a.owner_id = $2::uuid and ss.source_id = src.id)
      order by src.created_at desc
      limit 5`,
    [teamId, userId]
  );

  return { totals, mastery, subjects, weakPoints, untouched };
}
