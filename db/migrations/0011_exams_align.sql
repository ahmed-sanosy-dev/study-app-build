-- مطابقة جدول الامتحانات مع سكيما الحي: اسم اختياري ووقت تعديل
alter table exams add column if not exists label text;
alter table exams add column if not exists updated_at timestamp with time zone not null default now();
