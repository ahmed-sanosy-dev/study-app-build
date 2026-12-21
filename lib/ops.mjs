// تقارير التشغيل: الاستخدام، الطابور، والناقص — كلها قراءة من الجداول الحقيقية.
import { query, systemQuery } from './db.mjs';

const PURPOSE_LABELS = {
  ocr: 'قراءة الصفحات',
  chat: 'شات المحاضرة',
  assistant: 'شات المساعد',
  generate: 'توليد الأسئلة والبطاقات',
  quiz: 'الكويز',
  second_pass: 'التمريرة التانية للقراءة',
};

export function purposeLabel(p) {
  return PURPOSE_LABELS[p] || p || 'غير محدد';
}

export async function usageReport({ userId, days = 30 }) {
  const models = await systemQuery(
    `select provider, model_id,
            sum(requests_used)::int as requests,
            sum(tokens_in)::bigint as tokens_in,
            sum(tokens_out)::bigint as tokens_out,
            max(spent_at) as last_at
       from model_usage
      where day_key >= current_date - $1::int
      group by provider, model_id
      order by requests desc`,
    [days]
  );
  const purposes = await systemQuery(
    `select purpose,
            sum(requests_used)::int as requests,
            sum(tokens_in)::bigint as tokens_in,
            sum(tokens_out)::bigint as tokens_out
       from model_usage
      where day_key >= current_date - $1::int
      group by purpose
      order by requests desc`,
    [days]
  );
  return { models, purposes, days };
}

export async function queueState({ userId }) {
  const counts = await query(
    `select state, count(*)::int as n from ocr_queue where owner_id = $1::uuid group by state`,
    [userId]
  );
  const jobs = await query(
    `select q.source_id, q.state, q.phase, q.attempts, q.last_error, q.updated_at, s.title
       from ocr_queue q left join sources s on s.id = q.source_id
      where q.owner_id = $1::uuid
      order by q.updated_at desc
      limit 10`,
    [userId]
  );
  return { counts, jobs };
}

export async function resumeState({ userId, teamId }) {
  const cut = await query(
    `select s.id, s.title, s.status, s.page_count,
            (select count(*)::int from pages p where p.source_id = s.id and p.needs_review) as pending_review
       from sources s
      where s.team_id = $1::uuid and (s.scope = 'team' or s.owner_id = $2::uuid)
        and (s.status <> 'extracted' or exists (select 1 from pages p where p.source_id = s.id and p.needs_review))
      order by s.created_at desc
      limit 20`,
    [teamId, userId]
  );
  return { sources: cut };
}
