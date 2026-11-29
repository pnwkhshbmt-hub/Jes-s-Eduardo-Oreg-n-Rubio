-- ═══════════════════════════════════════════════════════════════════════
-- ORÉGON Intelligence · 0300 · Supabase Storage privado
--
-- Bucket privado "academic-files". Rutas: <owner_id>/<assignment_id>/<uuid>.<ext>
-- Solo el propietario (JWT con sub = owner_id) puede leer/escribir bajo su
-- carpeta. No hay URLs públicas: las descargas usan URLs firmadas de corta
-- duración generadas en el servidor tras verificar la sesión.
-- Los originales nunca se sobrescriben (no hay política UPDATE).
--
-- Requiere el esquema "storage" de Supabase (no existe en Postgres puro).
-- ═══════════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academic-files',
  'academic-files',
  false,
  15728640, -- 15 MiB
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy academic_files_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'academic-files'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy academic_files_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'academic-files'
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy academic_files_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'academic-files'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
