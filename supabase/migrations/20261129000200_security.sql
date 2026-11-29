-- ═══════════════════════════════════════════════════════════════════════
-- ORÉGON Intelligence · 0200 · Seguridad: RLS, permisos y credenciales
--
-- Modelo
--   · anon           → sin acceso a nada.
--   · authenticated  → solo sus filas (owner_id = auth.uid()). El servidor
--                      obtiene este rol con un JWT de corta duración que
--                      firma tras verificar la sesión de Auth.js.
--   · service_role   → solo funciones de autenticación y administración
--                      (este archivo); nunca en servicios de dominio.
-- ═══════════════════════════════════════════════════════════════════════

-- ── Permisos base ───────────────────────────────────────────────────────
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

-- El rol authenticated opera sobre las tablas de dominio; RLS filtra filas.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.user_preferences,
  public.academic_periods,
  public.subjects,
  public.assignments,
  public.assignment_attachments,
  public.grades,
  public.study_plans,
  public.study_sessions,
  public.assistant_conversations,
  public.assistant_messages,
  public.notifications
to authenticated;
-- Perfil: lectura y cambio de nombre visible; nunca alta ni baja.
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
-- Bitácora: solo lectura e inserción (inmutable).
grant select, insert on public.activity_logs to authenticated;

-- ── RLS en todas las tablas ─────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'user_preferences', 'academic_periods', 'subjects', 'assignments',
    'assignment_attachments', 'grades', 'study_plans', 'study_sessions',
    'assistant_conversations', 'assistant_messages', 'notifications', 'activity_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end;
$$;

create policy profiles_self_select on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_self_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Política uniforme "solo lo mío" para las tablas de dominio.
do $$
declare t text;
begin
  foreach t in array array[
    'user_preferences', 'academic_periods', 'subjects', 'assignments',
    'assignment_attachments', 'grades', 'study_plans', 'study_sessions',
    'assistant_conversations', 'assistant_messages', 'notifications'
  ] loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (owner_id = (select auth.uid()))
         with check (owner_id = (select auth.uid()))',
      t || '_owner_all', t);
  end loop;
end;
$$;

create policy activity_logs_owner_select on public.activity_logs
  for select to authenticated using (owner_id = (select auth.uid()));
create policy activity_logs_owner_insert on public.activity_logs
  for insert to authenticated with check (owner_id = (select auth.uid()));

-- ── Esquema privado: credenciales e intentos de acceso ──────────────────
-- No está expuesto por la API de datos y ningún rol cliente tiene permisos.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.credentials (
  profile_id     uuid primary key references public.profiles (id) on delete cascade,
  password_hash  text not null,
  updated_at     timestamptz not null default now(),
  constraint credentials_argon2id check (password_hash like '$argon2id$%')
);

create table private.login_attempts (
  id            bigint generated always as identity primary key,
  -- Clave de limitación: 'user:<usuario>' o 'ip:<dirección>'.
  key           text not null,
  succeeded     boolean not null,
  attempted_at  timestamptz not null default now()
);
create index login_attempts_key_time on private.login_attempts (key, attempted_at desc);

revoke all on all tables in schema private from public, anon, authenticated;

-- ── Funciones de autenticación (solo service_role) ──────────────────────
-- SECURITY DEFINER con search_path vacío: acceden a private.* sin exponerlo.

-- Devuelve identidad y hash para verificar en el servidor (Argon2id).
create function public.auth_get_owner_credentials(p_username text)
returns table (profile_id uuid, display_name text, password_hash text)
language sql
security definer
set search_path = ''
stable
as $$
  select p.id, p.display_name, c.password_hash
  from public.profiles p
  join private.credentials c on c.profile_id = p.id
  where p.username = lower(p_username);
$$;

-- Registra un intento y depura los de más de 30 días.
create function public.auth_record_login_attempt(p_keys text[], p_succeeded boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.login_attempts (key, succeeded)
  select k, p_succeeded from unnest(p_keys) as k;
  delete from private.login_attempts where attempted_at < now() - interval '30 days';
end;
$$;

-- Fallos consecutivos recientes por clave (se reinicia con un éxito).
create function public.auth_recent_failures(p_keys text[], p_window_minutes integer)
returns table (key text, failures integer, last_failure_at timestamptz)
language sql
security definer
set search_path = ''
stable
as $$
  select k.key,
         count(a.id)::integer,
         max(a.attempted_at)
  from unnest(p_keys) as k(key)
  left join private.login_attempts a
    on a.key = k.key
   and not a.succeeded
   and a.attempted_at > now() - make_interval(mins => p_window_minutes)
   and a.attempted_at > coalesce(
         (select max(s.attempted_at) from private.login_attempts s
           where s.key = k.key and s.succeeded),
         '-infinity'::timestamptz)
  group by k.key;
$$;

-- Comprueba que el propietario sigue existiendo (validación de sesión).
create function public.auth_owner_exists(p_profile_id uuid)
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select exists (select 1 from public.profiles where id = p_profile_id);
$$;

-- ── Funciones de administración (solo service_role, vía script local) ───
-- Crea al único propietario. Falla si ya existe uno.
create function public.admin_create_owner(
  p_username text, p_display_name text, p_password_hash text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  -- Serializa llamadas concurrentes para garantizar un único propietario.
  lock table public.profiles in exclusive mode;
  if exists (select 1 from public.profiles) then
    raise exception 'Ya existe un propietario; usa la opción de cambio de contraseña.'
      using errcode = 'P0001';
  end if;
  insert into public.profiles (username, display_name)
    values (lower(p_username), p_display_name)
    returning id into v_id;
  insert into private.credentials (profile_id, password_hash) values (v_id, p_password_hash);
  insert into public.user_preferences (owner_id) values (v_id);
  insert into public.activity_logs (owner_id, actor, action, entity_type, entity_id)
    values (v_id, 'system', 'owner.created', 'profile', v_id);
  return v_id;
end;
$$;

create function public.admin_set_owner_password(p_username text, p_password_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  select id into v_id from public.profiles where username = lower(p_username);
  if v_id is null then
    raise exception 'No existe el usuario indicado.' using errcode = 'P0002';
  end if;
  update private.credentials
     set password_hash = p_password_hash, updated_at = now()
   where profile_id = v_id;
  -- Un cambio de contraseña reinicia los bloqueos de ese usuario.
  delete from private.login_attempts where key = 'user:' || lower(p_username);
  insert into public.activity_logs (owner_id, actor, action, entity_type, entity_id)
    values (v_id, 'system', 'owner.password_changed', 'profile', v_id);
end;
$$;

-- Siembra materias iniciales sin duplicar (idempotente).
create function public.admin_seed_subjects(p_owner_id uuid, p_subjects jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_count integer;
begin
  insert into public.subjects (owner_id, slug, name, position)
  select p_owner_id, s->>'slug', s->>'name', (s->>'position')::smallint
  from jsonb_array_elements(p_subjects) as s
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'auth_get_owner_credentials(text)',
    'auth_record_login_attempt(text[], boolean)',
    'auth_recent_failures(text[], integer)',
    'auth_owner_exists(uuid)',
    'admin_create_owner(text, text, text)',
    'admin_set_owner_password(text, text)',
    'admin_seed_subjects(uuid, jsonb)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end;
$$;
