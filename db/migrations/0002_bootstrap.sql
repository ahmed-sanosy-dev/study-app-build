-- تهيئة حساب جديد: صف بروفايل + أول فريق.
-- الدالة security definer لأن سياسة teams_write مش بتسمح لأي حد يعمل فريق
-- قبل ما يبقى عضو فيه (وده اللي بيمنع أي حد يعمل فريق لغيره).
create or replace function ensure_team(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  existing uuid;
  created uuid;
begin
  if uid is null then
    raise exception 'ensure_team: مفيش مستخدم في الجلسة';
  end if;

  select team_id into existing from team_members where user_id = uid limit 1;
  if existing is not null then
    return existing;
  end if;

  insert into profiles (id) values (uid) on conflict (id) do nothing;
  insert into teams (name, owner_id)
    values (coalesce(nullif(btrim(p_name), ''), 'فريقي'), uid)
    returning id into created;
  insert into team_members (team_id, user_id, role) values (created, uid, 'owner');
  return created;
end $$;

revoke all on function ensure_team(text) from public;
grant execute on function ensure_team(text) to authenticated;
