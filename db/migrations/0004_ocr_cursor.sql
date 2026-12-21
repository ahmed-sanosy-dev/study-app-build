-- مؤشر القراءة للصفحات الممسوحة: آخر صفحة اتقرت بـOCR.
-- من غيره، الصفحة اللي مطلعتهاش نص بتتعاد قراءتها كل مرة من غير ما المؤشر يتقدم.
alter table sources add column if not exists ocr_cursor integer not null default 0;
