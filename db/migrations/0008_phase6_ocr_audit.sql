-- 0008: سجل التمريرة التانية والاحتفاظ بأثر القراءة الأولى.
-- 1) ocr_confidence بعد تمريرة ناجحة لازم يوصف النص اللي موجود دلوقتي (نص موديل ملهوش ثقة
--    tesseract)، فنخلي الثقة null ونسيب رقم التمريرة الأولى في عموده.
alter table pages add column if not exists ocr_confidence_first_pass numeric;

-- 2) سجل الانتقالات ما يتمسحش مع المحاضرة: الصف يفضل والمرجع بيتفضّى.
do $$
declare
  cname text;
begin
  select conname into cname
  from pg_constraint
  where conrelid = 'model_events'::regclass
    and contype = 'f'
    and pg_get_constraintdef(oid) ilike '%source_id%';
  if cname is not null then
    execute format('alter table model_events drop constraint %I', cname);
  end if;
end $$;

alter table model_events
  add constraint model_events_source_id_fkey
  foreign key (source_id) references sources(id) on delete set null;
