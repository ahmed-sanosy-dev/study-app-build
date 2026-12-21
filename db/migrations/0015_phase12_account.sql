-- المرحلة 12: حساب الضيف وحذف الحساب.
-- الضيف بروفايل عادي مع علامة، عشان كل الشاشات تشتغل من غير فروع في الكود.
alter table profiles add column if not exists is_guest boolean not null default false;
alter table profiles add column if not exists guest_expires_at timestamptz;
alter table profiles add column if not exists deleted_at timestamptz;

create index if not exists profiles_guest_idx on profiles (is_guest, guest_expires_at);
