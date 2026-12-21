// مراجعة قبل الامتحان: أهم اللي المادة بتاعت الامتحان محتاجاه، مرتب بالأولوية،
// وكله من محاولاتك الحقيقية ونقط ضعفك — مفيش توليد ولا مفتاح.
import { query } from './db.mjs';

export async function examReview({ examId, userId }) {
  const rows = await query(
    `select e.id, e.date, (e.date - current_date) as days_left, s.id as subject_id, s.name as subject_name
       from exams e join subjects s on s.id = e.subject_id
      where e.id = $1 and e.owner_id = $2`,
    [examId, userId],
  );
  const exam = rows[0];
  if (!exam) return { ok: false };

  const weak = await query(
    `select w.page_number, w.misses, w.state, src.id as source_id, src.title as source_title
       from weak_points w join sources src on src.id = w.source_id
      where w.owner_id = $1 and src.subject_id = $2 and w.state <> 'known'
      order by w.misses desc, w.due_at asc nulls last
      limit 10`,
    [userId, exam.subject_id],
  );

  // محاولات المادة: كويز المحاضرات + محاكاة الامتحان (اللي بقت مسجّلة باسم simulation).
  const attempts = await query(
    `select count(*)::int as n,
            count(*) filter (where a.correct)::int as right,
            count(*) filter (where a.source = 'simulation')::int as sim
       from attempts a
       join study_sessions ss on ss.id = a.session_id
       left join sources src on src.id = ss.source_id
       left join exams ex on ex.id = ss.exam_id
      where a.owner_id = $1
        and (src.subject_id = $2 or ex.subject_id = $2)`,
    [userId, exam.subject_id],
  );

  // «لسه مافتحتهاش» = مفيش جلسة ومفيش نقطة ضعف ومفيش محاولة على المحاضرة.
  const untouched = await query(
    `select src.id, src.title, src.page_count
       from sources src
      where src.subject_id = $1 and (src.scope = 'team' or src.owner_id = $2)
        and src.page_count > 0
        and not exists (select 1 from study_sessions ss where ss.source_id = src.id and ss.owner_id = $2)
        and not exists (select 1 from weak_points w where w.source_id = src.id and w.owner_id = $2)
        and not exists (
          select 1 from attempts a join study_sessions ss2 on ss2.id = a.session_id
           where ss2.source_id = src.id and a.owner_id = $2)
      order by src.created_at desc limit 5`,
    [exam.subject_id, userId],
  );

  const t = attempts[0] || { n: 0, right: 0 };
  return { ok: true, exam, weak, attempts: t, untouched };
}
