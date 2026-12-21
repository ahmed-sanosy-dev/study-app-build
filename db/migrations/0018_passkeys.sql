-- المرحلة 12: مفاتيح الدخول (Passkeys).
-- المفتاح العام بس بيتخزن؛ مفيش أي سر بيتحفظ على السيرفر.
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
