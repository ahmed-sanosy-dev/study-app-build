-- Supabase: الجداول الجديدة مش بتتفتح على الـData API تلقائيًا، والـRLS مش بتتفعل تلقائيًا.
-- 0001 بتعمل enable row level security لكل جدول، والملف ده بيدي الصلاحيات صريحة.
-- anon: ممنوع يقرا أي حاجة (التطبيق كله بعد الدخول)
-- authenticated: الصلاحيات الأساسية، وRLS هي اللي بتحدد الصفوف
-- service_role: للسيرفر (فانكشنز الترحيل والاستخراج)، وبيتجاوز RLS

grant usage on schema public to anon, authenticated, service_role;

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- أي جدول يتضاف بعد كده بياخد نفس الصلاحيات تلقائيًا
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
