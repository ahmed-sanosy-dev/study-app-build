-- مطابقة حالة المحاضرة مع الحي: 'ready' بقت مسموحة
alter table sources drop constraint if exists sources_status_check;
alter table sources add constraint sources_status_check check (status in ('uploaded','extracting','extracted','ocr_needed','failed','ready'));
