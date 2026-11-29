-- ═══════════════════════════════════════════════════════════════════════
-- ORÉGON Intelligence · 0100 · Esquema académico principal
--
-- Convenciones
--   · Toda fila pertenece a un propietario (owner_id → profiles.id).
--   · Las tablas hijas usan llaves foráneas compuestas (id, owner_id) para
--     que sea IMPOSIBLE relacionar registros de propietarios distintos.
--   · "Vencida" no se almacena: se calcula (due_at < now() y no completada).
--   · updated_at se mantiene con un trigger.
-- ═══════════════════════════════════════════════════════════════════════

-- ── Utilidades ──────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ── Tipos ───────────────────────────────────────────────────────────────
create type public.assignment_kind as enum
  ('task', 'project', 'exam', 'presentation', 'activity', 'other');
create type public.assignment_priority as enum ('low', 'medium', 'high');
create type public.assignment_status as enum ('pending', 'in_progress', 'completed');
create type public.record_source as enum ('form', 'assistant', 'photo');
create type public.ocr_status as enum ('not_requested', 'pending', 'done', 'failed');
create type public.grade_source as enum ('registered', 'estimated', 'pending_confirmation');
create type public.plan_scope as enum ('daily', 'weekly');
create type public.plan_status as enum ('proposed', 'accepted', 'modified', 'rejected');
create type public.session_status as enum ('planned', 'done', 'skipped');
create type public.message_role as enum ('user', 'assistant', 'tool');
create type public.notification_kind as enum
  ('due_reminder', 'upcoming', 'overdue', 'daily_summary', 'weekly_summary');
create type public.log_actor as enum ('owner', 'assistant', 'system');

-- ── profiles ────────────────────────────────────────────────────────────
-- Identidad del propietario. Las credenciales viven en el esquema privado.
create table public.profiles (
  id            uuid primary key default gen_random_uuid(),
  username      text not null,
  display_name  text not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9._-]{3,64}$'),
  constraint profiles_display_name_len check (char_length(display_name) between 1 and 120)
);
create unique index profiles_username_key on public.profiles (username);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ── user_preferences ────────────────────────────────────────────────────
create table public.user_preferences (
  owner_id                 uuid primary key references public.profiles (id) on delete cascade,
  timezone                 text not null default 'America/Mexico_City',
  -- Horas de anticipación para recordatorios de entrega (p. ej. {24, 2}).
  reminder_lead_hours      smallint[] not null default '{24}',
  daily_summary_enabled    boolean not null default false,
  weekly_summary_enabled   boolean not null default false,
  -- Si es true, RUBIO registra sin confirmar cuando no hay ambigüedad.
  assistant_auto_register  boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint prefs_lead_hours_range check (
    cardinality(reminder_lead_hours) <= 5
    and 1 <= all (reminder_lead_hours) and 336 >= all (reminder_lead_hours)
  )
);
create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- ── academic_periods ────────────────────────────────────────────────────
create table public.academic_periods (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  name        text not null,
  starts_on   date not null,
  ends_on     date not null,
  is_current  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint periods_dates check (ends_on >= starts_on),
  constraint periods_name_len check (char_length(name) between 1 and 120),
  constraint periods_id_owner_key unique (id, owner_id)
);
create unique index periods_one_current on public.academic_periods (owner_id) where is_current;
create unique index periods_owner_name on public.academic_periods (owner_id, lower(name));
create trigger academic_periods_updated_at before update on public.academic_periods
  for each row execute function public.set_updated_at();

-- ── subjects ────────────────────────────────────────────────────────────
create table public.subjects (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  slug         text not null,
  name         text not null,
  position     smallint not null default 0,
  notes        text,
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint subjects_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint subjects_name_len check (char_length(name) between 1 and 120),
  constraint subjects_notes_len check (notes is null or char_length(notes) <= 5000),
  constraint subjects_id_owner_key unique (id, owner_id)
);
-- Evita duplicados por slug y por nombre (sin distinguir mayúsculas).
create unique index subjects_owner_slug on public.subjects (owner_id, slug);
create unique index subjects_owner_name on public.subjects (owner_id, lower(name));
create trigger subjects_updated_at before update on public.subjects
  for each row execute function public.set_updated_at();

-- ── assignments ─────────────────────────────────────────────────────────
create table public.assignments (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.profiles (id) on delete cascade,
  subject_id    uuid not null,
  period_id     uuid,
  title         text not null,
  description   text,
  kind          public.assignment_kind not null default 'task',
  priority      public.assignment_priority not null default 'medium',
  status        public.assignment_status not null default 'pending',
  assigned_on   date,
  due_at        timestamptz,
  -- false: la entrega es "durante el día" (due_at = fin del día local).
  due_has_time  boolean not null default false,
  points        numeric(7, 2),
  source        public.record_source not null default 'form',
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint assignments_subject_fk foreign key (subject_id, owner_id)
    references public.subjects (id, owner_id) on delete restrict,
  constraint assignments_period_fk foreign key (period_id, owner_id)
    references public.academic_periods (id, owner_id) on delete restrict,
  constraint assignments_title_len check (char_length(title) between 1 and 200),
  constraint assignments_description_len check (description is null or char_length(description) <= 10000),
  constraint assignments_points_range check (points is null or (points >= 0 and points <= 10000)),
  -- Completada ⇔ tiene fecha de completado. Nunca se confunde con vencida.
  constraint assignments_completed_consistency check (
    (status = 'completed') = (completed_at is not null)
  ),
  constraint assignments_id_owner_key unique (id, owner_id)
);
create index assignments_owner_status_due on public.assignments (owner_id, status, due_at);
create index assignments_owner_subject on public.assignments (owner_id, subject_id);
create index assignments_subject_period on public.assignments (subject_id, period_id);
create trigger assignments_updated_at before update on public.assignments
  for each row execute function public.set_updated_at();

-- ── assignment_attachments ──────────────────────────────────────────────
-- El archivo original se guarda intacto en Storage; aquí solo metadatos.
create table public.assignment_attachments (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references public.profiles (id) on delete cascade,
  assignment_id  uuid not null,
  storage_path   text not null unique,
  original_name  text not null,
  mime_type      text not null,
  size_bytes     integer not null,
  sha256         text not null,
  ocr_status     public.ocr_status not null default 'not_requested',
  ocr_text       text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint attachments_assignment_fk foreign key (assignment_id, owner_id)
    references public.assignments (id, owner_id) on delete cascade,
  constraint attachments_mime check (mime_type in
    ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf')),
  constraint attachments_size check (size_bytes > 0 and size_bytes <= 15728640),
  constraint attachments_sha256 check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint attachments_path_owner check (storage_path like owner_id::text || '/%'),
  constraint attachments_name_len check (char_length(original_name) between 1 and 255)
);
-- El mismo archivo no se adjunta dos veces a la misma actividad.
create unique index attachments_assignment_sha on public.assignment_attachments (assignment_id, sha256);
create index attachments_owner on public.assignment_attachments (owner_id);
create trigger assignment_attachments_updated_at before update on public.assignment_attachments
  for each row execute function public.set_updated_at();

-- ── grades ──────────────────────────────────────────────────────────────
create table public.grades (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references public.profiles (id) on delete cascade,
  subject_id     uuid not null,
  assignment_id  uuid,
  period_id      uuid,
  title          text not null,
  score          numeric(7, 2) not null,
  max_score      numeric(7, 2) not null default 10,
  -- Ponderación en porcentaje, solo si el propietario la proporcionó.
  weight         numeric(5, 2),
  source         public.grade_source not null default 'registered',
  graded_on      date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint grades_subject_fk foreign key (subject_id, owner_id)
    references public.subjects (id, owner_id) on delete restrict,
  constraint grades_assignment_fk foreign key (assignment_id, owner_id)
    references public.assignments (id, owner_id) on delete set null (assignment_id),
  constraint grades_period_fk foreign key (period_id, owner_id)
    references public.academic_periods (id, owner_id) on delete restrict,
  constraint grades_max_positive check (max_score > 0),
  constraint grades_score_range check (score >= 0 and score <= max_score),
  constraint grades_weight_range check (weight is null or (weight > 0 and weight <= 100)),
  constraint grades_title_len check (char_length(title) between 1 and 200)
);
-- Una actividad tiene como máximo una calificación.
create unique index grades_assignment_unique on public.grades (assignment_id) where assignment_id is not null;
create index grades_owner_subject on public.grades (owner_id, subject_id, graded_on);
create trigger grades_updated_at before update on public.grades
  for each row execute function public.set_updated_at();

-- ── study_plans / study_sessions ────────────────────────────────────────
create table public.study_plans (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  scope       public.plan_scope not null,
  starts_on   date not null,
  ends_on     date not null,
  status      public.plan_status not null default 'proposed',
  summary     text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint plans_dates check (ends_on >= starts_on and ends_on - starts_on <= 31),
  constraint plans_id_owner_key unique (id, owner_id)
);
create index plans_owner_dates on public.study_plans (owner_id, starts_on);
create trigger study_plans_updated_at before update on public.study_plans
  for each row execute function public.set_updated_at();

create table public.study_sessions (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references public.profiles (id) on delete cascade,
  plan_id           uuid not null,
  assignment_id     uuid,
  scheduled_on      date not null,
  -- Solo se fija hora si el propietario indicó su disponibilidad.
  start_time        time,
  duration_minutes  smallint,
  position          smallint not null default 0,
  status            public.session_status not null default 'planned',
  note              text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint sessions_plan_fk foreign key (plan_id, owner_id)
    references public.study_plans (id, owner_id) on delete cascade,
  constraint sessions_assignment_fk foreign key (assignment_id, owner_id)
    references public.assignments (id, owner_id) on delete set null (assignment_id),
  constraint sessions_duration check (duration_minutes is null or duration_minutes between 5 and 720)
);
create index sessions_plan on public.study_sessions (plan_id, scheduled_on, position);
create index sessions_owner_assignment on public.study_sessions (owner_id, assignment_id);
create trigger study_sessions_updated_at before update on public.study_sessions
  for each row execute function public.set_updated_at();

-- ── assistant_conversations / assistant_messages ────────────────────────
create table public.assistant_conversations (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  title        text,
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint conversations_id_owner_key unique (id, owner_id)
);
create index conversations_owner_updated on public.assistant_conversations (owner_id, updated_at desc);
create trigger assistant_conversations_updated_at before update on public.assistant_conversations
  for each row execute function public.set_updated_at();

create table public.assistant_messages (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles (id) on delete cascade,
  conversation_id  uuid not null,
  role             public.message_role not null,
  content          text not null default '',
  tool_name        text,
  tool_payload     jsonb,
  input_tokens     integer,
  output_tokens    integer,
  created_at       timestamptz not null default now(),
  constraint messages_conversation_fk foreign key (conversation_id, owner_id)
    references public.assistant_conversations (id, owner_id) on delete cascade,
  constraint messages_content_len check (char_length(content) <= 50000),
  constraint messages_tokens check (
    (input_tokens is null or input_tokens >= 0) and (output_tokens is null or output_tokens >= 0)
  )
);
create index messages_conversation_created on public.assistant_messages (conversation_id, created_at);
create index messages_owner_created on public.assistant_messages (owner_id, created_at);

-- ── notifications ───────────────────────────────────────────────────────
create table public.notifications (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references public.profiles (id) on delete cascade,
  kind           public.notification_kind not null,
  assignment_id  uuid,
  title          text not null,
  body           text,
  scheduled_for  timestamptz not null,
  sent_at        timestamptz,
  read_at        timestamptz,
  -- Evita enviar el mismo aviso dos veces (p. ej. "due_reminder:<id>:24").
  dedupe_key     text not null,
  created_at     timestamptz not null default now(),
  constraint notifications_assignment_fk foreign key (assignment_id, owner_id)
    references public.assignments (id, owner_id) on delete cascade,
  constraint notifications_title_len check (char_length(title) between 1 and 200)
);
create unique index notifications_owner_dedupe on public.notifications (owner_id, dedupe_key);
create index notifications_pending on public.notifications (scheduled_for) where sent_at is null;

-- ── activity_logs (solo inserción) ──────────────────────────────────────
create table public.activity_logs (
  id           bigint generated always as identity primary key,
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  actor        public.log_actor not null,
  action       text not null,
  entity_type  text,
  entity_id    uuid,
  details      jsonb,
  created_at   timestamptz not null default now(),
  constraint logs_action_format check (action ~ '^[a-z_]+\.[a-z_]+$')
);
create index logs_owner_created on public.activity_logs (owner_id, created_at desc);
create index logs_entity on public.activity_logs (entity_type, entity_id);
