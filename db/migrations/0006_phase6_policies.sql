-- سياسات المرحلة ٦: أسئلة الكويز بتتبع المخرج، وعدادات الحصص للسيرفر بس.

drop policy if exists quiz_questions_read on quiz_questions;
create policy quiz_questions_read on quiz_questions for select using (
  exists (
    select 1 from artifacts a
    where a.id = quiz_questions.artifact_id
      and ((a.scope = 'team' and is_member(a.team_id)) or (a.scope = 'private' and a.owner_id = auth.uid()))
  )
);

drop policy if exists quiz_questions_write on quiz_questions;
create policy quiz_questions_write on quiz_questions for all using (
  exists (
    select 1 from artifacts a
    where a.id = quiz_questions.artifact_id
      and ((a.scope = 'team' and can_edit(a.team_id)) or (a.scope = 'private' and a.owner_id = auth.uid()))
  )
) with check (
  exists (
    select 1 from artifacts a
    where a.id = quiz_questions.artifact_id
      and ((a.scope = 'team' and can_edit(a.team_id)) or (a.scope = 'private' and a.owner_id = auth.uid()))
  )
);

-- عدادات الحصص وسجل الانتقالات: جداول تشغيل، مش بيانات طالب.
-- القراءة والكتابة للسيرفر بجلسة المستخدم (الزيادة الذرّية بتحصل في نفس الجلسة)،
-- ومفيش أي قراءة من المتصفح.
alter table model_usage enable row level security;
drop policy if exists model_usage_write on model_usage;
create policy model_usage_write on model_usage for all using (true) with check (true);

alter table model_events enable row level security;
drop policy if exists model_events_write on model_events;
create policy model_events_write on model_events for all using (true) with check (true);
