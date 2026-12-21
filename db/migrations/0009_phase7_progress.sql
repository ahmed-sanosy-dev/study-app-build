-- 0009: محاولة واحدة لكل (محاضرة، مستوى، صاحب) بتتحدّث مكانها.
-- بنضيف على study_sessions: المستوى، ووقت آخر تحديث، والنتيجة اللي قبلها (تاريخ لاحقًا من غير ما نغيّر الجدول).
alter table study_sessions add column if not exists level text;
alter table study_sessions add column if not exists updated_at timestamptz not null default now();
alter table study_sessions add column if not exists previous_score real;
alter table study_sessions add column if not exists artifact_id uuid references artifacts(id) on delete set null;

create unique index if not exists uq_study_sessions_quiz
  on study_sessions (source_id, owner_id, kind, coalesce(level, ''))
  where kind = 'quiz';

-- إجابة واحدة لكل سؤال في المحاولة: إعادة الإجابة بتحدّث مش بتكرر
create unique index if not exists uq_attempts_item
  on attempts (session_id, item_id)
  where item_id is not null;

-- نقطة ضعف واحدة لكل صفحة في المحاضرة
create unique index if not exists uq_weak_points_page
  on weak_points (source_id, owner_id, page_number)
  where concept_id is null;
