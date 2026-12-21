// تقرير الاكتمال: لكل محاضرة، إيه اللي اتولد عليها من المخرجات الأربعة،
// وآخر نتيجة محاكاة امتحان. بيقرا المتخزن بس — مفيش أي توليد.
import { query } from './db.mjs';

const KINDS = [
  ['quiz', 'كويز وملخص'],
  ['flashcards', 'فلاش كاردز'],
  ['essay', 'أسئلة مقالية'],
  ['mindmap', 'خريطة ذهنية'],
];

export async function completionReport({ userId, teamId }) {
  const sources = await query(
    `select s.id, s.title, s.page_count, sub.name as subject_name,
            (select count(*)::int from pages p where p.source_id = s.id and length(coalesce(p.text,'')) >= 40) as text_pages
       from sources s
       join subjects sub on sub.id = s.subject_id
      where sub.team_id = $1 and (s.scope = 'team' or s.owner_id = $2)
      order by sub.name, s.created_at desc`,
    [teamId, userId],
  );

  const artifacts = await query(
    `select a.source_id, a.kind, count(*)::int as n
       from artifacts a
       join sources s on s.id = a.source_id
       join subjects sub on sub.id = s.subject_id
      where sub.team_id = $1 and (s.scope = 'team' or s.owner_id = $2) and a.status = 'done'
      group by a.source_id, a.kind`,
    [teamId, userId],
  );

  const exams = await query(
    `select ss.id, ss.score, ss.finished_at
       from study_sessions ss
      where ss.owner_id = $1 and ss.kind = 'exam' and ss.status = 'done'
      order by ss.finished_at desc nulls last
      limit 5`,
    [userId],
  );

  const bySource = new Map();
  for (const row of artifacts) {
    const set = bySource.get(row.source_id) || new Set();
    set.add(row.kind);
    bySource.set(row.source_id, set);
  }

  const lectures = sources.map((row) => {
    const done = bySource.get(row.id) || new Set();
    const items = KINDS.map(([kind, label]) => ({ kind, label, done: done.has(kind) }));
    const finished = items.filter((item) => item.done).length;
    return {
      id: row.id,
      title: row.title,
      subjectName: row.subject_name,
      pageCount: row.page_count,
      textPages: row.text_pages,
      items,
      finished,
      total: items.length,
      percent: Math.round((finished / items.length) * 100),
    };
  });

  const finishedLectures = lectures.filter((item) => item.finished === item.total).length;
  const totalPercent = lectures.length
    ? Math.round(lectures.reduce((sum, item) => sum + item.percent, 0) / lectures.length)
    : null;

  return {
    lectures,
    kinds: KINDS.map(([kind, label]) => ({ kind, label })),
    examRuns: exams.map((row) => ({ id: row.id, score: row.score, finishedAt: row.finished_at })),
    totals: {
      lectures: lectures.length,
      finishedLectures,
      percent: totalPercent,
      noText: lectures.filter((item) => item.textPages === 0).length,
    },
  };
}
