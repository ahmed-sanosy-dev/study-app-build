-- جداول المراحل ٨–١١ (مستخرجة من سكيما النسخة الحية) — بلا سياسات RLS (الوضع المحلي RLS_STRICT=0)

CREATE TABLE public.absence_days (
    owner_id uuid NOT NULL,
    day date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: api_keys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.api_keys (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    name text DEFAULT 'مفتاحي'::text NOT NULL,
    key_hash text NOT NULL,
    key_prefix text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone,
    revoked_at timestamp with time zone
);


--
-- Name: artifacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.books (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source_id uuid NOT NULL,
    subject_id uuid NOT NULL,
    team_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    scope text DEFAULT 'team'::text NOT NULL,
    title text NOT NULL,
    page_count integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'proposed'::text NOT NULL,
    payload jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    committed_at timestamp with time zone,
    proposed_at timestamp with time zone,
    CONSTRAINT books_scope_check CHECK ((scope = ANY (ARRAY['team'::text, 'private'::text]))),
    CONSTRAINT books_status_check CHECK ((status = ANY (ARRAY['proposed'::text, 'split'::text, 'rejected'::text])))
);


--
-- Name: chat_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    session_id uuid NOT NULL,
    role text NOT NULL,
    text text NOT NULL,
    citations jsonb DEFAULT '[]'::jsonb NOT NULL,
    pages integer[] DEFAULT '{}'::integer[] NOT NULL,
    found boolean,
    model text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chat_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text])))
);


--
-- Name: chat_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    team_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    scope text DEFAULT 'private'::text NOT NULL,
    kind text DEFAULT 'book'::text NOT NULL,
    source_id uuid,
    title text DEFAULT 'محادثة'::text NOT NULL,
    mode text DEFAULT 'book-only'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chat_sessions_kind_check CHECK ((kind = ANY (ARRAY['book'::text, 'assistant'::text]))),
    CONSTRAINT chat_sessions_mode_check CHECK ((mode = ANY (ARRAY['book-only'::text, 'mixed'::text]))),
    CONSTRAINT chat_sessions_scope_check CHECK ((scope = ANY (ARRAY['team'::text, 'private'::text])))
);


--
-- Name: chunks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.drive_credentials (
    owner_id uuid NOT NULL,
    refresh_token text NOT NULL,
    access_token text,
    expires_at timestamp with time zone,
    scope text,
    connected_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone,
    revoked boolean DEFAULT false NOT NULL
);


--
-- Name: drive_files; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.drive_files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    folder_id uuid NOT NULL,
    team_id uuid NOT NULL,
    external_id text NOT NULL,
    name text NOT NULL,
    mime_type text,
    size_bytes bigint,
    modified_time timestamp with time zone,
    source_id uuid,
    status text DEFAULT 'new'::text NOT NULL,
    detail text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT drive_files_status_check CHECK ((status = ANY (ARRAY['new'::text, 'imported'::text, 'skipped'::text, 'failed'::text])))
);


--
-- Name: drive_folders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.drive_folders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    team_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    scope text DEFAULT 'team'::text NOT NULL,
    subject_id uuid,
    external_id text NOT NULL,
    name text,
    shared_with text,
    last_scan_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT drive_folders_scope_check CHECK ((scope = ANY (ARRAY['team'::text, 'private'::text])))
);


--
-- Name: essay_answers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.essay_answers (
    owner_id uuid NOT NULL,
    artifact_id uuid NOT NULL,
    source_id uuid NOT NULL,
    essay_index integer NOT NULL,
    answer text DEFAULT ''::text NOT NULL,
    verdict text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT essay_answers_essay_index_check CHECK ((essay_index >= 0)),
    CONSTRAINT essay_answers_verdict_check CHECK ((verdict = ANY (ARRAY['known'::text, 'review'::text])))
);


--
-- Name: exams; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ocr_queue (
    source_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    state text DEFAULT 'queued'::text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    heartbeat_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    phase text DEFAULT 'read'::text NOT NULL,
    CONSTRAINT ocr_queue_phase_check CHECK ((phase = ANY (ARRAY['read'::text, 'second'::text])))
);


--
-- Name: pages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pomodoro_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    source_id uuid,
    minutes numeric NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    ends_at timestamp with time zone NOT NULL,
    ended_at timestamp with time zone,
    status text DEFAULT 'running'::text NOT NULL,
    CONSTRAINT pomodoro_sessions_minutes_check CHECK ((minutes > (0)::numeric)),
    CONSTRAINT pomodoro_sessions_status_check CHECK ((status = ANY (ARRAY['running'::text, 'done'::text, 'stopped'::text])))
);


--
-- Name: pre_exam_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pre_exam_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    source_id uuid NOT NULL,
    pages integer[] DEFAULT '{}'::integer[] NOT NULL,
    minutes numeric NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    ends_at timestamp with time zone NOT NULL,
    finished_at timestamp with time zone,
    pages_total integer,
    pages_ok integer,
    status text DEFAULT 'running'::text NOT NULL,
    CONSTRAINT pre_exam_sessions_minutes_check CHECK ((minutes > (0)::numeric)),
    CONSTRAINT pre_exam_sessions_status_check CHECK ((status = ANY (ARRAY['running'::text, 'done'::text])))
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    endpoint text NOT NULL,
    p256dh text NOT NULL,
    auth text NOT NULL,
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_ok_at timestamp with time zone,
    fail_count integer DEFAULT 0 NOT NULL,
    gone boolean DEFAULT false NOT NULL
);


--
-- Name: quiz_questions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reminder_runs (
    owner_id uuid NOT NULL,
    date date NOT NULL,
    kind text DEFAULT 'morning'::text NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    status text DEFAULT 'sent'::text NOT NULL,
    detail text,
    CONSTRAINT reminder_runs_status_check CHECK ((status = ANY (ARRAY['sent'::text, 'empty'::text, 'failed'::text])))
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

ALTER TABLE public.absence_days ENABLE ROW LEVEL SECURITY;

--
-- Name: absence_days absence_days_own; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

--
-- Name: api_keys api_keys_own; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;

--
-- Name: books books_read; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: chat_messages chat_messages_read; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: chat_sessions chat_sessions_read; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.drive_credentials ENABLE ROW LEVEL SECURITY;

--
-- Name: drive_credentials drive_credentials_own; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.drive_files ENABLE ROW LEVEL SECURITY;

--
-- Name: drive_files drive_files_read; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.drive_folders ENABLE ROW LEVEL SECURITY;

--
-- Name: drive_folders drive_folders_read; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.essay_answers ENABLE ROW LEVEL SECURITY;

--
-- Name: essay_answers essay_answers_own; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.ocr_queue ENABLE ROW LEVEL SECURITY;

--
-- Name: pages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pomodoro_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: pre_exam_sessions pre_exam_own; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.pre_exam_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: push_subscriptions push_subscriptions_own; Type: POLICY; Schema: public; Owner: -
--

ALTER TABLE public.reminder_runs ENABLE ROW LEVEL SECURITY;

--
-- Name: reminder_runs reminder_runs_insert_own; Type: POLICY; Schema: public; Owner: -
--
