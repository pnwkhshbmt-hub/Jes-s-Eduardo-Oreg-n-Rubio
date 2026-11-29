-- ═══════════════════════════════════════════════════════════════════════
-- ORÉGON Intelligence · 0600 · Permisos explícitos de service_role
--
-- El rol de autenticación/procesos solo necesita LISTAR perfiles (saber si
-- existe el propietario y recorrerlos en el proceso programado). Se concede
-- de forma explícita para no depender de los privilegios por defecto de
-- Supabase.
-- ═══════════════════════════════════════════════════════════════════════
grant usage on schema public to service_role;
grant select on public.profiles to service_role;
