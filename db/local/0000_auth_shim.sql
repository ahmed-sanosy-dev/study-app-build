-- بديل محلي لـauth.uid() بتاعة Supabase (بيتطبق في التطوير المحلي بس، مش في Supabase)
create schema if not exists auth;

create or replace function auth.uid() returns uuid
  language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
