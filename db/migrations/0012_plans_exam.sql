alter table plans add column if not exists exam_id uuid references exams(id) on delete set null;
