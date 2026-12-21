-- دخول محلي فقط (في الإنتاج Supabase Auth هو اللي بيمسك الدخول)
create table if not exists local_users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

create table if not exists local_sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references local_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
