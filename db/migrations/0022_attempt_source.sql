-- مصدر المحاولة: كويز المحاضرة ولا محاكاة امتحان. الجلسة بتشيل الامتحان بتاعها
-- عشان نقدر نحسب محاولات المادة من الاتنين.
alter table attempts add column if not exists source text not null default 'quiz'
  check (source in ('quiz','flashcards','simulation'));

alter table study_sessions add column if not exists exam_id uuid references exams(id) on delete set null;
