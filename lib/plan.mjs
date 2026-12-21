// توليد الخطة من أقرب امتحان: الصفحات بتتوزع على الأيام اللي قبل الامتحان.
import { query } from './db.mjs';

const DAY = 86400000;

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export async function generatePlanForNearestExam({ userId, teamId }) {
  const exams = await query(
    `select e.id, e.date, e.subject_id, s.name as subject_name
       from exams e join subjects s on s.id = e.subject_id
      where e.owner_id = $1::uuid and s.team_id = $2::uuid and e.date >= current_date
      order by e.date asc limit 1`,
    [userId, teamId]
  );
  const exam = exams[0];
  if (!exam) return { error: 'مفيش امتحان قادم. ضيف امتحان الأول.' };

  const sources = await query(
    `select id, title, page_count from sources
      where subject_id = $1::uuid and (scope = 'team' or owner_id = $2::uuid)
      order by created_at asc`,
    [exam.subject_id, userId]
  );
  if (!sources.length) return { error: 'المادة اللي عليها الامتحان مفيش فيها محاضرات لسه.' };

  const totalPages = sources.reduce((n, s) => n + (Number(s.page_count) || 0), 0);
  if (!totalPages) return { error: 'المحاضرات لسه مااتقرتش، فمفيش صفحات تتوزع.' };

  const today = startOfDay(new Date());
  const examDay = startOfDay(exam.date);
  const days = Math.max(1, Math.round((examDay - today) / DAY));
  const perDay = Math.max(1, Math.ceil(totalPages / days));

  await query('delete from plans where owner_id = $1::uuid and exam_id = $2::uuid', [userId, exam.id]);
  const planRows = await query(
    `insert into plans (subject_id, owner_id, basis, exam_id) values ($1::uuid, $2::uuid, $3, $4::uuid) returning *`,
    [exam.subject_id, userId, 'أقرب امتحان: ' + exam.subject_name, exam.id]
  );
  const plan = planRows[0];

  const sourceIds = sources.map((s) => s.id);
  let pageCursor = 1;
  let dayIndex = 0;
  const items = [];
  while (pageCursor <= totalPages) {
    const from = pageCursor;
    const to = Math.min(totalPages, pageCursor + perDay - 1);
    const date = new Date(today.getTime() + dayIndex * DAY);
    items.push({ date, from, to });
    pageCursor = to + 1;
    dayIndex += 1;
  }

  for (const item of items) {
    const dateStr = `${item.date.getFullYear()}-${String(item.date.getMonth() + 1).padStart(2, '0')}-${String(item.date.getDate()).padStart(2, '0')}`;
    await query(
      `insert into plan_items (plan_id, date, subject_id, source_ids, activity, minutes)
       values ($1::uuid, $2::date, $3::uuid, $4::jsonb, $5, $6)`,
      [
        plan.id,
        dateStr,
        exam.subject_id,
        JSON.stringify(sourceIds),
        item.from === item.to ? `صفحة ${item.from}` : `من ${item.from} إلى ${item.to}`,
        (item.to - item.from + 1) * 2,
      ]
    );
  }

  return { plan, exam, days, totalPages, items: items.length };
}
