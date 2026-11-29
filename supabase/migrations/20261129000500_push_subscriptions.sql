-- ═══════════════════════════════════════════════════════════════════════
-- ORÉGON Intelligence · 0500 · Suscripciones a notificaciones push
--
-- Una fila por dispositivo (iPhone/iPad con la app instalada). Las claves
-- son públicas del navegador (cifrado del mensaje); no son secretos del servidor.
-- ═══════════════════════════════════════════════════════════════════════

create table public.push_subscriptions (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles (id) on delete cascade,
  endpoint         text not null,
  p256dh           text not null,
  auth             text not null,
  user_agent       text,
  failure_count    smallint not null default 0,
  last_success_at  timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint push_endpoint_https check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  constraint push_keys_format check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$' and auth ~ '^[A-Za-z0-9_-]{16,32}$')
);
create unique index push_subscriptions_endpoint on public.push_subscriptions (endpoint);
create index push_subscriptions_owner on public.push_subscriptions (owner_id);
create trigger push_subscriptions_updated_at before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;
alter table public.push_subscriptions force row level security;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
create policy push_subscriptions_owner_all on public.push_subscriptions
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
