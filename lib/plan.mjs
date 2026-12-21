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
      `insert into plan_items (plan_id, date, subject_id, source_ids, activity, minutes, page_from, page_to, kind)
       values ($1::uuid, $2::date, $3::uuid, $4::jsonb, $5, $6, $7, $8, 'study')`,
      [
        plan.id,
        dateStr,
        exam.subject_id,
        JSON.stringify(sourceIds),
        item.from === item.to ? `صفحة ${item.from}` : `من ${item.from} إلى ${item.to}`,
        (item.to - item.from + 1) * 2,
        item.from,
        item.to,
      ]
    );
  }

  return { plan, exam, days, totalPages, items: items.length };
}

function parseRange(item) {
  if (item.page_from && item.page_to) return { from: item.page_from, to: item.page_to };
  const nums = String(item.activity || '').match(/\d+/g) || [];
  if (!nums.length) return null;
  const from = Number(nums[0]);
  const to = Number(nums[1] || nums[0]);
  return { from, to };
}

function dateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// إعادة توزيع الباقي: البنود اللي لسه ماخلصتش بتتجمع، وبتتوزع تاني على الأيام اللي فاضلة
// لحد الامتحان. اللي خلص مابيتلمسش.
export async function rescheduleRemaining({ userId, planId }) {
  const plans = await query(
    `select p.id, p.subject_id, p.exam_id, e.date as exam_date, s.name as subject_name
       from plans p
       left join exams e on e.id = p.exam_id
       left join subjects s on s.id = p.subject_id
      where p.id = $1::uuid and p.owner_id = $2::uuid`,
    [planId, userId]
  );
  const plan = plans[0];
  if (!plan) return { error: 'الخطة مش موجودة.' };

  const today = startOfDay(new Date());
  const examDay = plan.exam_date ? startOfDay(plan.exam_date) : new Date(today.getTime() + 14 * DAY);
  const days = Math.max(1, Math.round((examDay - today) / DAY));

  const pending = await query(
    `select id, activity, page_from, page_to, date from plan_items
      where plan_id = $1::uuid and done = false and date >= current_date
      order by date, id`,
    [plan.id]
  );
  if (!pending.length) return { error: 'مفيش بنود باقية تتوزع.' };

  const ranges = pending.map(parseRange).filter(Boolean);
  if (!ranges.length) return { error: 'البنود الباقية ملهاش أرقام صفحات، فمش عارفين نوزع إيه.' };

  const totalPages = ranges.reduce((n, r) => n + (r.to - r.from + 1), 0);
  const sourceIds = (await query('select source_ids from plan_items where plan_id = $1::uuid limit 1', [plan.id]))[0]?.source_ids || [];

  await query('delete from plan_items where plan_id = $1::uuid and done = false and date >= current_date', [plan.id]);

  const perDay = Math.max(1, Math.ceil(totalPages / days));
  let cursor = 1;
  let written = 0;
  for (let i = 0; i < days && cursor <= totalPages; i += 1) {
    const from = cursor;
    const to = Math.min(totalPages, cursor + perDay - 1);
    const date = new Date(today.getTime() + i * DAY);
    await query(
      `insert into plan_items (plan_id, date, subject_id, source_ids, activity, minutes, page_from, page_to, kind)
       values ($1::uuid, $2::date, $3::uuid, $4::jsonb, $5, $6, $7, $8, 'study')`,
      [
        plan.id,
        dateStr(date),
        plan.subject_id,
        JSON.stringify(sourceIds),
        from === to ? `صفحة ${from}` : `من ${from} إلى ${to}`,
        (to - from + 1) * 2,
        from,
        to,
      ]
    );
    cursor = to + 1;
    written += 1;
  }

  return { ok: true, planId: plan.id, totalPages, days, perDay, items: written };
}

// خطة إنقاذ: الباقي بيتحسب، ولو مش هيدخل في الأيام الفاضلة بنقولها بالأرقام
// وبنسيب اللي مش هيلحق في الآخر بدل ما نكدب على الطالب.
export async function rescuePlan({ userId, teamId, dailyCap = 30 }) {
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
  const needed = Math.ceil(totalPages / days);
  const feasible = needed <= dailyCap;
  const perDay = Math.min(needed, dailyCap);
  const fitDays = Math.min(days, Math.ceil(totalPages / perDay));
  const fitPages = Math.min(totalPages, perDay * fitDays);

  await query('delete from plans where owner_id = $1::uuid and exam_id = $2::uuid', [userId, exam.id]);
  const planRows = await query(
    `insert into plans (subject_id, owner_id, basis, exam_id) values ($1::uuid, $2::uuid, $3, $4::uuid) returning *`,
    [exam.subject_id, userId, 'خطة إنقاذ: ' + exam.subject_name, exam.id]
  );
  const plan = planRows[0];
  const sourceIds = sources.map((s) => s.id);

  let cursor = 1;
  for (let i = 0; i < fitDays && cursor <= totalPages; i += 1) {
    const from = cursor;
    const to = Math.min(totalPages, cursor + perDay - 1);
    const date = new Date(today.getTime() + i * DAY);
    await query(
      `insert into plan_items (plan_id, date, subject_id, source_ids, activity, minutes, page_from, page_to, kind)
       values ($1::uuid, $2::date, $3::uuid, $4::jsonb, $5, $6, $7, $8, 'rescue')`,
      [
        plan.id,
        dateStr(date),
        exam.subject_id,
        JSON.stringify(sourceIds),
        from === to ? `صفحة ${from}` : `من ${from} إلى ${to}`,
        (to - from + 1) * 3,
        from,
        to,
      ]
    );
    cursor = to + 1;
  }

  // يوم مراجعة قبل الامتحان، لو فيه يوم فاضي.
  if (fitDays < days) {
    const reviewDay = new Date(examDay.getTime() - DAY);
    await query(
      `insert into plan_items (plan_id, date, subject_id, source_ids, activity, minutes, kind)
       values ($1::uuid, $2::date, $3::uuid, $4::jsonb, $5, $6, 'review')`,
      [plan.id, dateStr(reviewDay), exam.subject_id, JSON.stringify(sourceIds), 'مراجعة سريعة قبل الامتحان', 60]
    );
  }

  return {
    ok: true,
    plan,
    exam,
    days,
    totalPages,
    perDay,
    feasible,
    covered: fitPages,
    short: totalPages - fitPages,
    warning: feasible
      ? null
      : `الباقي ${totalPages} صفحة في ${days} يوم، وده ${needed} صفحة في اليوم. خطة الإنقاذ بتحط ${perDay} في اليوم، فباقي ${totalPages - fitPages} صفحة مش هتلحق.`,
  };
}

export async function setItemDone({ userId, itemId, done }) {
  const rows = await query(
    `update plan_items pi set done = $3
       from plans p
      where pi.id = $1 and p.id = pi.plan_id and p.owner_id = $2::uuid
      returning pi.id, pi.done`,
    [itemId, userId, done]
  );
  return rows[0] || null;
}
