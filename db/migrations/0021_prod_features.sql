-- ترحيل 0021: الحاجات اللي موجودة محليًا ومش في الإنتاج، ومحتاجة تشتغل قبل التشغيل.
-- ده مدموج من 0015 + 0016 + 0017 + 0018 (نفس الـDDL بالظبط)، ومحمي عشان يتشغّل
-- على قاعدة فيها جزء منه من غير ما يقع.
--
-- ⚠️ ده مش بيتشغّل على الإنتاج دلوقتي. بيتشغّل في خطوة النشر.
--    (0020 مش بيتشغّل على الإنتاج خالص — الإنتاج هو المرجع بتاعه.)

-- 0015: حساب الضيف وحذف الحساب
alter table profiles add column if not exists is_guest boolean not null default false;
alter table profiles add column if not exists guest_expires_at timestamptz;
alter table profiles add column if not exists deleted_at timestamptz;
create index if not exists profiles_guest_idx on profiles (is_guest, guest_expires_at);

-- 0016: الحسابات المتمسحة
create table if not exists deleted_accounts (
  id         uuid primary key,
  deleted_at timestamptz not null default now()
);

-- 0017: نطاق الصفحات في الخطة
alter table plan_items add column if not exists page_from integer;
alter table plan_items add column if not exists page_to integer;
alter table plan_items add column if not exists kind text not null default 'study';

-- تعبئة الصفوف القديمة — بس لو العمود activity موجود والنص فيه أرقام،
-- عشان ما نوقعش على صيغة مختلفة في قاعدة تانية.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'plan_items' and column_name = 'activity') then
    update plan_items
       set page_from = nullif(substring(activity from '[0-9]+'), '')::int
     where page_from is null and activity ~ '[0-9]';
    update plan_items
       set page_to = nullif(substring(substring(activity from '[0-9]+[^0-9]*[0-9]+') from '[0-9]+$'), '')::int
     where page_to is null and activity ~ '[0-9]+[^0-9]*[0-9]+';
  end if;
end $$;

-- 0018: مفاتيح الدخول (Passkeys)
create table if not exists passkeys (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references profiles(id) on delete cascade,
  credential_id text not null unique,
  public_key    text not null,
  counter       integer not null default 0,
  transports    text,
  label         text,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index if not exists passkeys_user_idx on passkeys (user_id);
