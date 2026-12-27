-- Kioku 会話 (v1.36) — à exécuter UNE fois dans Supabase : SQL Editor → New query → coller → Run
-- Deux petites tables À PART de ta progression (kioku_state n'est jamais touchée).

-- Minutes de conversation utilisées par mois (écrites seulement par la fonction « kaiwa », jamais par l'app).
create table if not exists public.kaiwa_usage (
  user_id    uuid not null references auth.users (id) on delete cascade,
  month      text not null,             -- ex. '2026-12'
  seconds    integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);

alter table public.kaiwa_usage enable row level security;
drop policy if exists "kaiwa_usage_select_own" on public.kaiwa_usage;
create policy "kaiwa_usage_select_own" on public.kaiwa_usage
  for select using (auth.uid() = user_id);
-- pas d'insert / update côté app : seule la fonction (clé service) écrit ici, pour que le plafond reste fiable.

-- Mémoire du tuteur : palier, scènes rejouées, erreurs fréquentes, ce que tu lui as raconté.
create table if not exists public.kaiwa_memory (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.kaiwa_memory enable row level security;
drop policy if exists "kaiwa_memory_select_own" on public.kaiwa_memory;
drop policy if exists "kaiwa_memory_insert_own" on public.kaiwa_memory;
drop policy if exists "kaiwa_memory_update_own" on public.kaiwa_memory;
create policy "kaiwa_memory_select_own" on public.kaiwa_memory
  for select using (auth.uid() = user_id);
create policy "kaiwa_memory_insert_own" on public.kaiwa_memory
  for insert with check (auth.uid() = user_id);
create policy "kaiwa_memory_update_own" on public.kaiwa_memory
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Ajout atomique de secondes (appelé par la fonction avec la clé service).
create or replace function public.kaiwa_add_seconds(p_user uuid, p_month text, p_sec integer)
returns integer
language sql
security definer
set search_path = public
as $$
  insert into public.kaiwa_usage (user_id, month, seconds, updated_at)
  values (p_user, p_month, greatest(0, p_sec), now())
  on conflict (user_id, month)
  do update set seconds = public.kaiwa_usage.seconds + greatest(0, excluded.seconds), updated_at = now()
  returning seconds;
$$;
revoke all on function public.kaiwa_add_seconds(uuid, text, integer) from public, anon, authenticated;

-- v1.45.5 — Journal des conversations : une ligne de texte compact par séance, écrite à la fin par l'app.
create table if not exists public.kaiwa_logs (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  started_at timestamptz not null,
  scene      text not null,
  sec        integer not null default 0,
  txt        text not null check (length(txt) <= 40000),
  created_at timestamptz not null default now()
);
create index if not exists kaiwa_logs_user_started on public.kaiwa_logs (user_id, started_at desc);

alter table public.kaiwa_logs enable row level security;
drop policy if exists "kaiwa_logs_select_own" on public.kaiwa_logs;
drop policy if exists "kaiwa_logs_insert_own" on public.kaiwa_logs;
drop policy if exists "kaiwa_logs_update_own" on public.kaiwa_logs;
drop policy if exists "kaiwa_logs_delete_own" on public.kaiwa_logs;
create policy "kaiwa_logs_select_own" on public.kaiwa_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "kaiwa_logs_insert_own" on public.kaiwa_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "kaiwa_logs_update_own" on public.kaiwa_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "kaiwa_logs_delete_own" on public.kaiwa_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- v1.55 — Le carnet de Sora : une page de notes par discussion (id = celui de kaiwa_logs), pour qu'il se souvienne d'un jour à l'autre.
create table if not exists public.kaiwa_carnet (
  id      uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at      timestamptz not null,
  scene   text not null,
  notes   jsonb not null check (length(notes::text) <= 8000),
  t       bigint not null
);
create index if not exists kaiwa_carnet_user_at on public.kaiwa_carnet (user_id, at desc);
alter table public.kaiwa_carnet enable row level security;
revoke all on public.kaiwa_carnet from anon;
grant select, insert, update, delete on public.kaiwa_carnet to authenticated;
drop policy if exists "kaiwa_carnet_own" on public.kaiwa_carnet;
create policy "kaiwa_carnet_own" on public.kaiwa_carnet for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
