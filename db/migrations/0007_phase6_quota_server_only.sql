-- 0007: عدّادات الحصص وسجل الانتقالات للسيرفر بس.
-- 0006 كانت بتدي صلاحية كاملة لأي جلسة مستخدم (using true / with check true)،
-- وده كان بيخلي المتصفح يقدر يقرا العدادات ويكتب فيها. هنا بنشيل الصلاحيات
-- ونشيل السياسات، فالوصول بقى من جلسة السيرفر بس (lib/db.mjs → systemQuery).
revoke all on table model_usage from authenticated;
revoke all on table model_usage from anon;
revoke all on table model_events from authenticated;
revoke all on table model_events from anon;

drop policy if exists model_usage_write on model_usage;
drop policy if exists model_events_write on model_events;
