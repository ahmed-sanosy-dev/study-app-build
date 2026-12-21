-- ترحيل 0020: مطابقة سكيما الإنتاج (المرجع: قاعدة الإنتاج نفسها)
-- اتولّد من مقارنة information_schema.columns / pg_constraint / pg_indexes
-- ٢٥ عمود + 16 فهرس + 46 قيد ناقص + تصحيح ٣ قيود
-- كل الخطوات محمية، فتقدر تتشغّل على قاعدة الإنتاج من غير ما تلمس حاجة موجودة

-- ١) الأعمدة الناقصة

alter table public.artifacts add column if not exists difficulty text default 'standard'::text not null;
alter table public.artifacts add column if not exists item_count integer default 20 not null;
alter table public.model_events add column if not exists tokens_estimate integer default 0 not null;
alter table public.model_events add column if not exists error_message text;
alter table public.pages add column if not exists ocr_decision text;
alter table public.pages add column if not exists ocr_decision_note text;
alter table public.pages add column if not exists ocr_candidate text;
alter table public.pages add column if not exists ocr_attempts integer default 0 not null;
alter table public.pages add column if not exists ocr_claimed_at timestamptz;
alter table public.profiles add column if not exists reminder_enabled boolean default false not null;
alter table public.profiles add column if not exists reminder_time time default '08:00:00'::time without time zone not null;
alter table public.profiles add column if not exists reminder_tz text default 'Africa/Cairo'::text not null;
alter table public.profiles add column if not exists study_system text default 'spaced'::text not null;
alter table public.profiles add column if not exists pomodoro_minutes integer default 25 not null;
alter table public.sources add column if not exists is_book boolean default false not null;
alter table public.sources add column if not exists book_id uuid;
alter table public.sources add column if not exists unit_no integer;
alter table public.sources add column if not exists book_page_from integer;
alter table public.sources add column if not exists book_page_to integer;
alter table public.study_sessions add column if not exists item_ids bigint[];
alter table public.study_sessions add column if not exists item_keys text[];
alter table public.study_sessions add column if not exists mode text;
alter table public.study_sessions add column if not exists deadline_at timestamptz;
alter table public.study_sessions add column if not exists answers jsonb;
alter table public.weak_points add column if not exists streak integer default 0 not null;

-- ٢) المفاتيح والقيود الناقصة

do $$ begin if not exists (select 1 from pg_constraint where conname = 'absence_days_pkey' and conrelid = 'public.absence_days'::regclass) then
  alter table public.absence_days add constraint absence_days_pkey PRIMARY KEY (owner_id, day);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'api_keys_pkey' and conrelid = 'public.api_keys'::regclass) then
  alter table public.api_keys add constraint api_keys_pkey PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'books_pkey' and conrelid = 'public.books'::regclass) then
  alter table public.books add constraint books_pkey PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'chat_messages_pkey' and conrelid = 'public.chat_messages'::regclass) then
  alter table public.chat_messages add constraint chat_messages_pkey PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'chat_sessions_pkey' and conrelid = 'public.chat_sessions'::regclass) then
  alter table public.chat_sessions add constraint chat_sessions_pkey PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_credentials_pkey' and conrelid = 'public.drive_credentials'::regclass) then
  alter table public.drive_credentials add constraint drive_credentials_pkey PRIMARY KEY (owner_id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_files_pkey' and conrelid = 'public.drive_files'::regclass) then
  alter table public.drive_files add constraint drive_files_pkey PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_folders_pkey' and conrelid = 'public.drive_folders'::regclass) then
  alter table public.drive_folders add constraint drive_folders_pkey PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'essay_answers_pkey' and conrelid = 'public.essay_answers'::regclass) then
  alter table public.essay_answers add constraint essay_answers_pkey PRIMARY KEY (owner_id, artifact_id, essay_index);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'ocr_queue_pkey' and conrelid = 'public.ocr_queue'::regclass) then
  alter table public.ocr_queue add constraint ocr_queue_pkey PRIMARY KEY (source_id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'pomodoro_sessions_pkey' and conrelid = 'public.pomodoro_sessions'::regclass) then
  alter table public.pomodoro_sessions add constraint pomodoro_sessions_pkey PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'pre_exam_sessions_pkey' and conrelid = 'public.pre_exam_sessions'::regclass) then
  alter table public.pre_exam_sessions add constraint pre_exam_sessions_pkey PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'push_subscriptions_pkey' and conrelid = 'public.push_subscriptions'::regclass) then
  alter table public.push_subscriptions add constraint push_subscriptions_pkey PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'reminder_runs_pkey' and conrelid = 'public.reminder_runs'::regclass) then
  alter table public.reminder_runs add constraint reminder_runs_pkey PRIMARY KEY (owner_id, date, kind);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'api_keys_key_hash_key' and conrelid = 'public.api_keys'::regclass) then
  alter table public.api_keys add constraint api_keys_key_hash_key UNIQUE (key_hash);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'books_source_id_key' and conrelid = 'public.books'::regclass) then
  alter table public.books add constraint books_source_id_key UNIQUE (source_id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_files_folder_id_external_id_key' and conrelid = 'public.drive_files'::regclass) then
  alter table public.drive_files add constraint drive_files_folder_id_external_id_key UNIQUE (folder_id, external_id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_folders_team_id_external_id_key' and conrelid = 'public.drive_folders'::regclass) then
  alter table public.drive_folders add constraint drive_folders_team_id_external_id_key UNIQUE (team_id, external_id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'push_subscriptions_endpoint_key' and conrelid = 'public.push_subscriptions'::regclass) then
  alter table public.push_subscriptions add constraint push_subscriptions_endpoint_key UNIQUE (endpoint);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'api_keys_owner_id_fkey' and conrelid = 'public.api_keys'::regclass) then
  alter table public.api_keys add constraint api_keys_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'books_owner_id_fkey' and conrelid = 'public.books'::regclass) then
  alter table public.books add constraint books_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'books_source_id_fkey' and conrelid = 'public.books'::regclass) then
  alter table public.books add constraint books_source_id_fkey FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'books_subject_id_fkey' and conrelid = 'public.books'::regclass) then
  alter table public.books add constraint books_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'books_team_id_fkey' and conrelid = 'public.books'::regclass) then
  alter table public.books add constraint books_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'chat_messages_session_id_fkey' and conrelid = 'public.chat_messages'::regclass) then
  alter table public.chat_messages add constraint chat_messages_session_id_fkey FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'chat_sessions_owner_id_fkey' and conrelid = 'public.chat_sessions'::regclass) then
  alter table public.chat_sessions add constraint chat_sessions_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'chat_sessions_source_id_fkey' and conrelid = 'public.chat_sessions'::regclass) then
  alter table public.chat_sessions add constraint chat_sessions_source_id_fkey FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'chat_sessions_team_id_fkey' and conrelid = 'public.chat_sessions'::regclass) then
  alter table public.chat_sessions add constraint chat_sessions_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_credentials_owner_id_fkey' and conrelid = 'public.drive_credentials'::regclass) then
  alter table public.drive_credentials add constraint drive_credentials_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_files_folder_id_fkey' and conrelid = 'public.drive_files'::regclass) then
  alter table public.drive_files add constraint drive_files_folder_id_fkey FOREIGN KEY (folder_id) REFERENCES drive_folders(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_files_source_id_fkey' and conrelid = 'public.drive_files'::regclass) then
  alter table public.drive_files add constraint drive_files_source_id_fkey FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE SET NULL;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_files_team_id_fkey' and conrelid = 'public.drive_files'::regclass) then
  alter table public.drive_files add constraint drive_files_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_folders_owner_id_fkey' and conrelid = 'public.drive_folders'::regclass) then
  alter table public.drive_folders add constraint drive_folders_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_folders_subject_id_fkey' and conrelid = 'public.drive_folders'::regclass) then
  alter table public.drive_folders add constraint drive_folders_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'drive_folders_team_id_fkey' and conrelid = 'public.drive_folders'::regclass) then
  alter table public.drive_folders add constraint drive_folders_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'essay_answers_artifact_id_fkey' and conrelid = 'public.essay_answers'::regclass) then
  alter table public.essay_answers add constraint essay_answers_artifact_id_fkey FOREIGN KEY (artifact_id) REFERENCES artifacts(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'essay_answers_owner_id_fkey' and conrelid = 'public.essay_answers'::regclass) then
  alter table public.essay_answers add constraint essay_answers_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'essay_answers_source_id_fkey' and conrelid = 'public.essay_answers'::regclass) then
  alter table public.essay_answers add constraint essay_answers_source_id_fkey FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'ocr_queue_source_id_fkey' and conrelid = 'public.ocr_queue'::regclass) then
  alter table public.ocr_queue add constraint ocr_queue_source_id_fkey FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'pomodoro_sessions_owner_id_fkey' and conrelid = 'public.pomodoro_sessions'::regclass) then
  alter table public.pomodoro_sessions add constraint pomodoro_sessions_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'pomodoro_sessions_source_id_fkey' and conrelid = 'public.pomodoro_sessions'::regclass) then
  alter table public.pomodoro_sessions add constraint pomodoro_sessions_source_id_fkey FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE SET NULL;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'pre_exam_sessions_owner_id_fkey' and conrelid = 'public.pre_exam_sessions'::regclass) then
  alter table public.pre_exam_sessions add constraint pre_exam_sessions_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'pre_exam_sessions_source_id_fkey' and conrelid = 'public.pre_exam_sessions'::regclass) then
  alter table public.pre_exam_sessions add constraint pre_exam_sessions_source_id_fkey FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'push_subscriptions_owner_id_fkey' and conrelid = 'public.push_subscriptions'::regclass) then
  alter table public.push_subscriptions add constraint push_subscriptions_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'reminder_runs_owner_id_fkey' and conrelid = 'public.reminder_runs'::regclass) then
  alter table public.reminder_runs add constraint reminder_runs_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'sources_book_id_fkey' and conrelid = 'public.sources'::regclass) then
  alter table public.sources add constraint sources_book_id_fkey FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE SET NULL;
end if; end $$;

-- ٣) الفهارس الناقصة

create index if not exists api_keys_owner_idx ON public.api_keys USING btree (owner_id);
create index if not exists idx_artifacts_variant ON public.artifacts USING btree (source_id, kind, level, difficulty, item_count);
create index if not exists idx_chat_messages_session ON public.chat_messages USING btree (session_id, created_at);
create index if not exists idx_chat_sessions_owner ON public.chat_sessions USING btree (owner_id, updated_at DESC);
create index if not exists idx_chat_sessions_source ON public.chat_sessions USING btree (source_id);
create index if not exists idx_drive_files_folder ON public.drive_files USING btree (folder_id, status);
create index if not exists idx_exams_owner_date ON public.exams USING btree (owner_id, date);
create index if not exists idx_model_events_too_large ON public.model_events USING btree (created_at DESC) WHERE (reason = 'too-large'::text);
create index if not exists ocr_queue_state_idx ON public.ocr_queue USING btree (state, updated_at);
create unique index if not exists uq_plans_exam ON public.plans USING btree (owner_id, exam_id) WHERE (exam_id IS NOT NULL);
create index if not exists idx_pomodoro_owner_status ON public.pomodoro_sessions USING btree (owner_id, status, ends_at DESC);
create index if not exists idx_pre_exam_owner ON public.pre_exam_sessions USING btree (owner_id, source_id, started_at DESC);
create index if not exists idx_push_subs_owner ON public.push_subscriptions USING btree (owner_id) WHERE (gone = false);
create index if not exists idx_sources_book ON public.sources USING btree (book_id, unit_no);
create index if not exists idx_study_sessions_exam ON public.study_sessions USING btree (source_id, owner_id, kind, finished_at DESC) WHERE (kind = 'exam'::text);
create index if not exists idx_weak_points_due ON public.weak_points USING btree (owner_id, due_at) WHERE (concept_id IS NULL);

-- ٤) تصحيح القيود المتغيّرة

-- model_usage: المفتاح في الإنتاج مركّب؛ محليًا كان (id) وده بيكسر on conflict في reserve
alter table public.model_usage drop column if exists id;
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'model_usage_pkey' and conrelid = 'public.model_usage'::regclass
             and pg_get_constraintdef(oid) <> 'PRIMARY KEY (provider, model_id, day_key, purpose)') then
    alter table public.model_usage drop constraint model_usage_pkey;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'model_usage_pkey' and conrelid = 'public.model_usage'::regclass) then
    alter table public.model_usage add constraint model_usage_pkey primary key (provider, model_id, day_key, purpose);
  end if;
end $$;

-- plans.exam_id: الإنتاج ON DELETE CASCADE
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'plans_exam_id_fkey' and conrelid = 'public.plans'::regclass
             and pg_get_constraintdef(oid) <> 'FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE') then
    alter table public.plans drop constraint plans_exam_id_fkey;
    alter table public.plans add constraint plans_exam_id_fkey foreign key (exam_id) references public.exams(id) on delete cascade;
  end if;
end $$;

-- sources.status: 'ready' مفيش أي كود بيكتبها في قاعدة السيرفر، فبتتشال زي الإنتاج
-- (الصفوف القديمة اللي فيها 'ready' بتتحول لـ'extracted' قبل ما القيد يتضيّق)
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'sources_status_check' and conrelid = 'public.sources'::regclass
             and pg_get_constraintdef(oid) like '%ready%') then
    update public.sources set status = 'extracted' where status = 'ready';
    alter table public.sources drop constraint sources_status_check;
    alter table public.sources add constraint sources_status_check check (status in ('uploaded','extracting','extracted','ocr_needed','failed'));
  end if;
end $$;

-- فهرس artifacts الفريد بيشمل difficulty و item_count زي الإنتاج
do $$ begin
  if exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'uq_artifacts_one_done'
             and indexdef not like '%difficulty, item_count%') then
    drop index public.uq_artifacts_one_done;
  end if;
end $$;
create unique index if not exists uq_artifacts_one_done ON public.artifacts USING btree (source_id, kind, COALESCE(level, ''::text), difficulty, item_count) WHERE (status = 'done'::text);
