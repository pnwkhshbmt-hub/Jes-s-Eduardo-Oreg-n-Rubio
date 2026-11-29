-- ═══════════════════════════════════════════════════════════════════════
-- ORÉGON Intelligence · 0400 · Planificación y recordatorios
--
-- Disponibilidad de estudio por día de la semana (opcional). Sin ella, los
-- planes no asignan horarios ni duraciones (no se inventan).
-- Índice para avisos visibles no leídos.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.user_preferences
  add column study_minutes_by_weekday smallint[],
  add constraint prefs_study_minutes check (
    study_minutes_by_weekday is null
    or (cardinality(study_minutes_by_weekday) = 7
        and 0 <= all (study_minutes_by_weekday)
        and 720 >= all (study_minutes_by_weekday))
  );

comment on column public.user_preferences.study_minutes_by_weekday is
  'Minutos disponibles para estudiar por día: índice 1 = domingo … 7 = sábado. NULL = no indicado.';

create index notifications_owner_visible on public.notifications (owner_id, scheduled_for desc) where read_at is null;

-- Plan por alcance y fecha: un solo plan vigente (no rechazado) por alcance y día de inicio.
create unique index plans_owner_scope_start_active on public.study_plans (owner_id, scope, starts_on)
  where status <> 'rejected';
