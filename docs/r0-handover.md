# R0 — تسليم

## اللي اتبنى

- Next.js (App Router) على 3100، عربي RTL من الـhtml، وكل المسافات بخصائص منطقية.
- 22 جدول على Postgres، فيهم `profiles`, `teams`, `team_members`، وكل جدول محتوى فيه `team_id` + `owner_id` + `scope` (team | private).
- RLS مفعّلة ومكتوبة في ملف الترحيل نفسه لكل جدول، ودوال `is_member` / `can_edit` / `is_owner` بتبقى SECURITY DEFINER.
- التقدم (`study_sessions`, `attempts`, `weak_points`, `concepts`) خاص بصاحبه حتى لو المحاضرة مشتركة.
- دخول حقيقي (scrypt + كوكي httpOnly موقّع HMAC) ومسارات محمية بتحويل لـ/login.
- رفع PDF: بصمة SHA-256، منع تكرار في نفس المادة، صف في `sources`، وملف على التخزين بمسار `{team_id}/{source_id}.pdf`.
- نظام تصميم كامل في `app/globals.css` وصفحة `/design` بتعرض التوكنز والمكونات والحالات الأربعة والشاشات التلاتة.

## الأرقام اللي اتشغلت فعلاً

- `node scripts/migrate.mjs`: طبق 3 ملفات ترحيل، 25 جدول في public (22 منهم من 0001 + جدولين محليين للدخول + schema_migrations).
- `node scripts/test-r0.mjs`: 12/12 — RLS على كل الجداول، المكتبة المشتركة بتتشاف للأعضاء بس، الخاصة لصاحبها، الغريب مرفوض قراءة وكتابة، المشاهد بيقرا ومش بيكتب، ومحاولة تحويل مادة خاصة لمشتركة بترجع 0 صف.
- `node scripts/test-r0-flow.mjs`: 13/13 — حساب، دخول صح/غلط، رفع ملف حقيقي (74 كيلو)، الملف على التخزين بنفس الحجم، صف بمسار وبصمة، ونفس الملف مرفوض كتكرار.
- صفحات `/login`, `/`, `/preview/subjects`, `/preview/subject`, `/design` بترجع 200 من سيرفر Next.

## الحدود المعروفة

- دخول Next للتطبيق ما يقدرش يستضيف PGlite (WebAssembly بيتوقف جوه الـdev server)، فالإثبات عبر HTTP اتعمل على قاعدة حقيقية في أول تشغيل، وبعد كده الإثباتات على مستوى السكربتات + الصفحات من غير قاعدة. الحل الدائم: Postgres حقيقي (Supabase).
- الدخول محلي دلوقتي، والتحويل لـSupabase Auth لسه.


## R0.1 — الدخول والرفع

### ملفات لازم تتطبق على Supabase بالترتيب
1. `db/migrations/0001_init.sql` — الجداول والسياسات.
2. `db/migrations/0002_bootstrap.sql` — دالة `ensure_team(text)`: بتعمل صف البروفايل وأول فريق لأي حساب جديد، لأن سياسة `teams_write` بتمنع الإنشاء المباشر.
3. `db/supabase/0001_grants.sql` — صلاحيات `authenticated` و`service_role` (ملف خاص بـSupabase، مش بيتطبق محليًا).

### متغيرات البيئة للإنتاج
- `DATABASE_URL` — اتصال Postgres (Supabase).
- `NEXT_PUBLIC_SUPABASE_URL` — رابط المشروع.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — المفتاح العام (publishable key)؛ ده اللي بيتبعت للمتصفح.
- `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` — للسيرفر بس، للـStorage (المفتاح السري).
- `SUPABASE_BUCKET=lectures` — باكِت خاص.
- `SESSION_SECRET` — توقيع روابط الرفع المحلية والكوكيز.
- `RLS_STRICT=1` — يمنع أي استعلام بره سياق مستخدم.

### مسار الدخول
- الفورم بيروح لـ`/api/auth/signin` و`/api/auth/signup` (POST عادي، شغال من غير JS).
- `lib/auth.mjs` بيسأل: فيه `NEXT_PUBLIC_SUPABASE_URL`؟ يبقى Supabase Auth، وإلا المزوّد المحلي.
- كل استعلام بيانات بيمر من `asUser`: معاملة + `request.jwt.claims` + `set local role authenticated`، فالـRLS بتتطبق زي Supabase بالظبط.

### مسار الرفع
- `beginUploadAction` بيعمل الصف ويرجّع رابط موقّع (`createSignedUploadUrl` على Supabase).
- المتصفح بيرفع الملف مباشرة على Storage (مش بيعدي على الفانكشن).
- `finishUploadAction` بيتأكد إن الملف موجود وحجمه مطابق قبل ما يثبت `storage_path`.
