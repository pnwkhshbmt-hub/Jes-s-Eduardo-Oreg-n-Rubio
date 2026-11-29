-- Emulación mínima de Supabase para pruebas en PostgreSQL puro.
-- Reproduce: roles (anon, authenticated, service_role), auth.uid() leyendo
-- los claims del JWT como lo hace PostgREST, y el esquema storage con
-- storage.foldername(). NO se usa en producción.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end;
$$;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

-- Réplica del usuario "postgres" de Supabase: NO es superusuario, pero tiene
-- BYPASSRLS y pertenece a authenticated y service_role. Es el usuario de la
-- cadena de conexión directa, así que las pruebas reproducen ese riesgo.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'supabase_like_postgres') then
    create role supabase_like_postgres login bypassrls nosuperuser;
  end if;
end;
$$;
grant authenticated, service_role to supabase_like_postgres;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

grant usage on schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id), name text not null
);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
grant execute on function storage.foldername(text) to authenticated;

-- Como en Supabase, el usuario "postgres" puede consultar el catálogo de buckets.
grant usage on schema storage to supabase_like_postgres;
grant select on storage.buckets to supabase_like_postgres;
