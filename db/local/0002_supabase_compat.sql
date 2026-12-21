-- محليًا: نفس أدوار Supabase ونفس auth.uid() بالظبط،
-- عشان مسار الإنتاج (set local role authenticated + request.jwt.claims) يتجرب هنا زي ما هو.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
end $$;

create or replace function auth.uid() returns uuid
  language sql stable as $$
  select nullif(
    coalesce(
      nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub',
      nullif(current_setting('request.jwt.claim.sub', true), '')
    ),
    ''
  )::uuid;
$$;

grant usage on schema public to anon, authenticated;
-- محليًا بس: Supabase بيدي authenticated صلاحية على schema auth، وهنا لازم نديها بالصريح
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
grant execute on all functions in schema public to authenticated;

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
