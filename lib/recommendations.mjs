// التوصيات: إيه اللي يستحق وقت أحمد دلوقتي، وليه. كل سطر ليه سبب مكتوب
// وليه لينك. الترتيب: امتحان قريب ← مراجعة مستحقة ← نقطة ضعف ← محاضرة من غير كويز.
import { query } from './db.mjs';
import { countPhrase } from './count';

const MAX = 4;

export async function recommendations({ userId, teamId }) {
  const exams = await query(
    `select e.id, e.date, e.kind, s.name as subject_name,
            (e.date - current_date) as days_left
       from exams e join subjects s on s.id = e.subject_id
      where e.owner_id = $1 and s.team_id = $2 and e.date >= current_date
      order by e.date asc limit 1`,
    [userId, teamId],
  );

  const due = await query(
    `select count(*)::int as n, min(due_at) as next_due
       from weak_points
      where owner_id = $1 and (due_at is null or due_at <= now()) and state <> 'known'`,
    [userId],
  );

  const weak = await query(
    `select w.page_number, w.misses, s.id as source_id, s.title
       from weak_points w join sources s on s.id = w.source_id
      where w.owner_id = $1 and s.team_id = $2 and w.state <> 'known'
      order by w.misses desc, w.last_seen desc nulls last
      limit 1`,
    [userId, teamId],
  );

  const noQuiz = await query(
    `select s.id, s.title, sub.name as subject_name
       from sources s
       join subjects sub on sub.id = s.subject_id
      where sub.team_id = $1
        and (s.scope = 'team' or s.owner_id = $2)
        and s.page_count > 0
        and not exists (
          select 1 from artifacts a
           where a.source_id = s.id and a.kind = 'quiz' and a.status = 'done'
        )
      order by s.created_at desc
      limit 1`,
    [teamId, userId],
  );

  const items = [];
  const exam = exams[0];
  if (exam) {
    const left = Number(exam.days_left);
    items.push({
      key: 'exam',
      hero: true,
      title: 'امتحان قريب',
      context: exam.subject_name,
      reason:
        left <= 0
          ? 'الامتحان النهاردة — راجع أهم حاجة قبل ما تدخل.'
          : left === 1
            ? 'فاضل يوم على الامتحان — محاكاة كاملة النهاردة.'
            : `فاضل ${countPhrase(left, 'day')} على الامتحان — ابدأ بمحاكاة كاملة.`,
      action: 'ابدأ محاكاة',
      href: '/exams/' + exam.id + '/simulate',
    });
  }

  if (due[0] && due[0].n > 0) {
    items.push({
      key: 'due',
      title: 'مراجعة مستحقة',
      reason:
        due[0].n === 1 ? 'في نقطة واحدة مستحقة للمراجعة النهاردة.' : `في ${due[0].n} نقاط مستحقة للمراجعة النهاردة.`,
      action: 'راجع دلوقتي',
      href: '/review',
    });
  }

  if (weak[0]) {
    items.push({
      key: 'weak',
      title: weak[0].title,
      reason: `أكتر نقطة بتتكرر فيها الغلط: صفحة ${weak[0].page_number} — غلطت فيها ${countPhrase(weak[0].misses, 'miss')}.`,
      action: 'افتح المحاضرة',
      href: '/sources/' + weak[0].source_id,
    });
  }

  if (noQuiz[0]) {
    items.push({
      key: 'no-quiz',
      title: noQuiz[0].title,
      reason: 'المحاضرة دي لسه من غير كويز — الكويز أسرع طريقة تعرف بيها إنت فاهم ولا لأ.',
      action: 'اعمل الكويز',
      href: '/sources/' + noQuiz[0].id,
    });
  }

  return items.slice(0, MAX);
}
