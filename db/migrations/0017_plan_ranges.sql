-- المرحلة 12: الخطة بقت تعرف نطاق الصفحات بالأرقام، عشان إعادة التوزيع وخطة الإنقاذ
-- يحسبوا الباقي من غير ما يقرأوا النص.
alter table plan_items add column if not exists page_from integer;
alter table plan_items add column if not exists page_to integer;
alter table plan_items add column if not exists kind text not null default 'study';

update plan_items
   set page_from = nullif(regexp_replace(activity, '^[^0-9]*([0-9]+).*$', '\1'), '')::int,
       page_to   = nullif(regexp_replace(activity, '^[^0-9]*[0-9]+[^0-9]*([0-9]+).*$', '\1'), '')::int
 where page_from is null and activity is not null;
