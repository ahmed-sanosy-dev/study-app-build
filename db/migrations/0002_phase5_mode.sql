-- المرحلة 5: وضع المادة (سيرفر / محلي / مختلط).
-- 'server' هو الافتراضي، فكل مادة موجودة بتفضل زي ما هي.
-- 'local' مش بيتكتب على السيرفر أصلاً (المادة المحلية مالهاش صف هنا)، ومسموح بيها
-- في القيد عشان لو مادة اتحولت واترجعت ما نكسرش القيد.
alter table subjects add column if not exists mode text not null default 'server';
alter table subjects drop constraint if exists subjects_mode_check;
alter table subjects add constraint subjects_mode_check check (mode in ('server','local','mixed'));
create index if not exists subjects_mode_idx on subjects (mode);
