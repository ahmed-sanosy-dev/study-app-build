-- كتابة الصفحات والقطع: الاستخراج بيكتب بصلاحيات المستخدم، فلازم سياسة كتابة
-- مربوطة بالمحاضرة اللي المستخدم شايفها. القراءة كانت موجودة من 0001.

drop policy if exists pages_write on pages;
create policy pages_write on pages for all using (
  exists (
    select 1 from sources s
    where s.id = pages.source_id
      and ((s.scope = 'team' and can_edit(s.team_id)) or (s.scope = 'private' and s.owner_id = auth.uid()))
  )
) with check (
  exists (
    select 1 from sources s
    where s.id = pages.source_id
      and ((s.scope = 'team' and can_edit(s.team_id)) or (s.scope = 'private' and s.owner_id = auth.uid()))
  )
);

drop policy if exists chunks_write on chunks;
create policy chunks_write on chunks for all using (
  exists (
    select 1 from pages p join sources s on s.id = p.source_id
    where p.id = chunks.page_id
      and ((s.scope = 'team' and can_edit(s.team_id)) or (s.scope = 'private' and s.owner_id = auth.uid()))
  )
) with check (
  exists (
    select 1 from pages p join sources s on s.id = p.source_id
    where p.id = chunks.page_id
      and ((s.scope = 'team' and can_edit(s.team_id)) or (s.scope = 'private' and s.owner_id = auth.uid()))
  )
);
