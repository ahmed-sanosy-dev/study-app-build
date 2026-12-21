-- الحسابات المتمسحة: بصمة عشان الكوكي القديم مايرجّعش الحساب تاني.
create table if not exists deleted_accounts (
  id         uuid primary key,
  deleted_at timestamptz not null default now()
);
