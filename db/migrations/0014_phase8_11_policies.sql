-- سياسات RLS لجداول المراحل ٨–١١ (منقولة من سكيما الحي)

CREATE POLICY absence_days_own ON public.absence_days USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: api_keys; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY api_keys_own ON public.api_keys USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: artifacts; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY books_read ON public.books FOR SELECT USING ((((scope = 'team'::text) AND public.is_member(team_id)) OR ((scope = 'private'::text) AND (owner_id = auth.uid()))));


--
-- Name: books books_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY books_write ON public.books USING ((((scope = 'team'::text) AND public.can_edit(team_id)) OR ((scope = 'private'::text) AND (owner_id = auth.uid())))) WITH CHECK ((((scope = 'team'::text) AND public.can_edit(team_id)) OR ((scope = 'private'::text) AND (owner_id = auth.uid()))));


--
-- Name: chat_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY chat_messages_read ON public.chat_messages FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.chat_sessions s
  WHERE ((s.id = chat_messages.session_id) AND (((s.scope = 'team'::text) AND public.is_member(s.team_id)) OR ((s.scope = 'private'::text) AND (s.owner_id = auth.uid())))))));


--
-- Name: chat_messages chat_messages_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY chat_messages_write ON public.chat_messages USING ((EXISTS ( SELECT 1
   FROM public.chat_sessions s
  WHERE ((s.id = chat_messages.session_id) AND (((s.scope = 'team'::text) AND public.can_edit(s.team_id)) OR ((s.scope = 'private'::text) AND (s.owner_id = auth.uid()))))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.chat_sessions s
  WHERE ((s.id = chat_messages.session_id) AND (((s.scope = 'team'::text) AND public.can_edit(s.team_id)) OR ((s.scope = 'private'::text) AND (s.owner_id = auth.uid())))))));


--
-- Name: chat_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY chat_sessions_read ON public.chat_sessions FOR SELECT USING ((((scope = 'team'::text) AND public.is_member(team_id)) OR ((scope = 'private'::text) AND (owner_id = auth.uid()))));


--
-- Name: chat_sessions chat_sessions_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY chat_sessions_write ON public.chat_sessions USING ((((scope = 'team'::text) AND public.can_edit(team_id)) OR ((scope = 'private'::text) AND (owner_id = auth.uid())))) WITH CHECK ((((scope = 'team'::text) AND public.can_edit(team_id)) OR ((scope = 'private'::text) AND (owner_id = auth.uid()))));


--
-- Name: chunks; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY drive_credentials_own ON public.drive_credentials USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: drive_files; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY drive_files_read ON public.drive_files FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.drive_folders f
  WHERE ((f.id = drive_files.folder_id) AND (((f.scope = 'team'::text) AND public.is_member(f.team_id)) OR ((f.scope = 'private'::text) AND (f.owner_id = auth.uid())))))));


--
-- Name: drive_files drive_files_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY drive_files_write ON public.drive_files USING ((EXISTS ( SELECT 1
   FROM public.drive_folders f
  WHERE ((f.id = drive_files.folder_id) AND (((f.scope = 'team'::text) AND public.can_edit(f.team_id)) OR ((f.scope = 'private'::text) AND (f.owner_id = auth.uid()))))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.drive_folders f
  WHERE ((f.id = drive_files.folder_id) AND (((f.scope = 'team'::text) AND public.can_edit(f.team_id)) OR ((f.scope = 'private'::text) AND (f.owner_id = auth.uid())))))));


--
-- Name: drive_folders; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY drive_folders_read ON public.drive_folders FOR SELECT USING ((((scope = 'team'::text) AND public.is_member(team_id)) OR ((scope = 'private'::text) AND (owner_id = auth.uid()))));


--
-- Name: drive_folders drive_folders_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY drive_folders_write ON public.drive_folders USING ((((scope = 'team'::text) AND public.can_edit(team_id)) OR ((scope = 'private'::text) AND (owner_id = auth.uid())))) WITH CHECK ((((scope = 'team'::text) AND public.can_edit(team_id)) OR ((scope = 'private'::text) AND (owner_id = auth.uid()))));


--
-- Name: essay_answers; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY essay_answers_own ON public.essay_answers USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: exams; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY pomodoro_own ON public.pomodoro_sessions USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: pomodoro_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY pre_exam_own ON public.pre_exam_sessions USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: pre_exam_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY push_subscriptions_own ON public.push_subscriptions USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: quiz_questions; Type: ROW SECURITY; Schema: public; Owner: -
--

CREATE POLICY reminder_runs_insert_own ON public.reminder_runs FOR INSERT WITH CHECK ((owner_id = auth.uid()));


--
-- Name: reminder_runs reminder_runs_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY reminder_runs_own ON public.reminder_runs FOR SELECT USING ((owner_id = auth.uid()));


--
-- Name: settings; Type: ROW SECURITY; Schema: public; Owner: -
--
