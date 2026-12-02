-- ============================================================================
-- CryptoShield — Supabase schema
--
-- Run this once against the connected Supabase project, e.g. paste it into
-- Supabase → SQL Editor → Run, or:
--   psql "$DATABASE_URL" -f supabase/schema.sql
--
-- It is idempotent: running it again only refreshes policies and functions.
--
-- Design notes
--  * Passwords are handled entirely by Supabase Auth (auth.users). This schema
--    never stores a password or a password hash.
--  * No plaintext message and no secret key is ever stored. Only the algorithm
--    name, the operation type, and an optional ciphertext are kept.
--  * Every user-specific table has Row Level Security enabled and only allows
--    rows where auth.uid() matches the owning user.
-- ============================================================================

create extension if not exists "pgcrypto";

-- --------------------------------------------------------------- profiles --
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------ encryption_history --
create table if not exists public.encryption_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  algorithm text not null check (char_length(algorithm) between 1 and 60),
  operation_type text not null check (operation_type in ('encrypt', 'decrypt', 'generate')),
  encrypted_output text check (encrypted_output is null or char_length(encrypted_output) <= 8000),
  created_at timestamptz not null default now()
);

create index if not exists encryption_history_user_created_idx
  on public.encryption_history (user_id, created_at desc);

-- ---------------------------------------------------------- user_activity --
create table if not exists public.user_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  encryption_count integer not null default 0 check (encryption_count >= 0),
  decryption_count integer not null default 0 check (decryption_count >= 0),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------ row level security
alter table public.profiles enable row level security;
alter table public.encryption_history enable row level security;
alter table public.user_activity enable row level security;

-- profiles: a user can only see and maintain their own profile row
drop policy if exists "profiles select own" on public.profiles;
create policy "profiles select own" on public.profiles
  for select to authenticated using (auth.uid() = id);

drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- encryption_history: own rows only, insert/select/delete
drop policy if exists "history select own" on public.encryption_history;
create policy "history select own" on public.encryption_history
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "history insert own" on public.encryption_history;
create policy "history insert own" on public.encryption_history
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "history delete own" on public.encryption_history;
create policy "history delete own" on public.encryption_history
  for delete to authenticated using (auth.uid() = user_id);

-- user_activity: counters are written through bump_user_activity() only
drop policy if exists "activity select own" on public.user_activity;
create policy "activity select own" on public.user_activity
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "activity insert own" on public.user_activity;
create policy "activity insert own" on public.user_activity
  for insert to authenticated with check (auth.uid() = user_id);

-- table privileges (RLS still filters every row)
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.encryption_history to authenticated;
grant select, insert on public.user_activity to authenticated;
revoke all on public.profiles from anon;
revoke all on public.encryption_history from anon;
revoke all on public.user_activity from anon;

-- ------------------------------------------------ profile on new auth user --
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do update set email = excluded.email;

  insert into public.user_activity (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------- activity counter helper --
-- Counters live in their own table, so increments go through a definer function
-- that always writes the caller's own row (auth.uid()) and never trusts a
-- user id supplied by the client.
create or replace function public.bump_user_activity(
  p_encryption integer default 0,
  p_decryption integer default 0
)
returns public.user_activity
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.user_activity;
  enc integer := coalesce(p_encryption, 0);
  dec integer := coalesce(p_decryption, 0);
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if enc < 0 or dec < 0 or enc > 100 or dec > 100 then
    raise exception 'invalid counter increment';
  end if;

  insert into public.user_activity (user_id, encryption_count, decryption_count, updated_at)
  values (auth.uid(), enc, dec, now())
  on conflict (user_id) do update
    set encryption_count = public.user_activity.encryption_count + excluded.encryption_count,
        decryption_count = public.user_activity.decryption_count + excluded.decryption_count,
        updated_at = now()
  returning * into result;

  return result;
end;
$$;

revoke all on function public.bump_user_activity(integer, integer) from public;
revoke all on function public.bump_user_activity(integer, integer) from anon;
grant execute on function public.bump_user_activity(integer, integer) to authenticated;

-- ============================================================================
-- Revision 2 — richer history details and per-user activity logs
--
-- Still no plaintext, no PASS KEY and no password is ever stored: the extra
-- columns describe an operation (lengths, source, file name) and the log table
-- only keeps a short human readable summary written by the signed-in user.
-- ============================================================================

alter table public.profiles
  add column if not exists full_name text not null default '',
  add column if not exists last_seen_at timestamptz;

alter table public.encryption_history
  add column if not exists details jsonb not null default '{}'::jsonb,
  add column if not exists input_length integer,
  add column if not exists output_length integer,
  add column if not exists source text not null default 'message',
  add column if not exists file_name text,
  add column if not exists kind text;

alter table public.encryption_history
  drop constraint if exists encryption_history_details_object;
alter table public.encryption_history
  add constraint encryption_history_details_object
  check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 2048);

alter table public.encryption_history
  drop constraint if exists encryption_history_details_size;
alter table public.encryption_history
  add constraint encryption_history_details_size
  check (details::text not similar to '%(pass|key|iv|plaintext)%');

alter table public.encryption_history
  drop constraint if exists encryption_history_source;
alter table public.encryption_history
  add constraint encryption_history_source
  check (source in ('message', 'file'));

alter table public.encryption_history
  drop constraint if exists encryption_history_lengths;
alter table public.encryption_history
  add constraint encryption_history_lengths
  check (
    (input_length is null or (input_length >= 0 and input_length <= 10000000))
    and (output_length is null or (output_length >= 0 and output_length <= 10000000))
  );

alter table public.encryption_history
  drop constraint if exists encryption_history_file_name;
alter table public.encryption_history
  add constraint encryption_history_file_name
  check (file_name is null or char_length(file_name) <= 200);

alter table public.encryption_history
  drop constraint if exists encryption_history_kind;
alter table public.encryption_history
  add constraint encryption_history_kind
  check (kind is null or char_length(kind) <= 40);

-- ------------------------------------------------------------ activity_logs --
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null default 'settings' check (char_length(action) between 1 and 40),
  detail text not null default '' check (char_length(detail) <= 300),
  severity text not null default 'info' check (severity in ('info', 'success', 'warning')),
  context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.activity_logs
  add column if not exists context jsonb not null default '{}'::jsonb;

alter table public.activity_logs
  drop constraint if exists activity_logs_context_object;
alter table public.activity_logs
  add constraint activity_logs_context_object
  check (jsonb_typeof(context) = 'object' and pg_column_size(context) <= 1024);

create index if not exists activity_logs_user_created_idx
  on public.activity_logs (user_id, created_at desc);

create index if not exists activity_logs_user_action_idx
  on public.activity_logs (user_id, action);

alter table public.activity_logs enable row level security;

drop policy if exists "logs select own" on public.activity_logs;
create policy "logs select own" on public.activity_logs
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "logs insert own" on public.activity_logs;
create policy "logs insert own" on public.activity_logs
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "logs delete own" on public.activity_logs;
create policy "logs delete own" on public.activity_logs
  for delete to authenticated using (auth.uid() = user_id);

grant select, insert, delete on public.activity_logs to authenticated;
revoke all on public.activity_logs from anon;

-- --------------------------------------------- last seen / profile touch-up --
create or replace function public.touch_profile()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  update public.profiles
    set last_seen_at = now()
    where id = auth.uid();
end;
$$;

revoke all on function public.touch_profile() from public;
revoke all on function public.touch_profile() from anon;
grant execute on function public.touch_profile() to authenticated;

-- ============================================================================
-- Revision 3 — encrypted_messages
--
-- A saved ciphertext library for the signed-in user: the ciphertext produced by
-- the encrypt panel, the algorithm that produced it and (for AES-GCM) the public
-- initialisation vector needed to decrypt it again.
--
-- Privacy rules, enforced by the column set itself:
--  * there is no plaintext column and no key column, by design;
--  * the IV is public data (it is not a secret and is useless without the key);
--  * `label` is a short user caption, not the message body.
-- Row Level Security restricts every statement to the owning user.
-- ============================================================================

create table if not exists public.encrypted_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null default '',
  algorithm text not null,
  ciphertext text not null,
  iv text,
  created_at timestamptz not null default now()
);

alter table public.encrypted_messages
  drop constraint if exists encrypted_messages_label_size;
alter table public.encrypted_messages
  add constraint encrypted_messages_label_size
  check (char_length(label) <= 120);

alter table public.encrypted_messages
  drop constraint if exists encrypted_messages_algorithm_size;
alter table public.encrypted_messages
  add constraint encrypted_messages_algorithm_size
  check (char_length(algorithm) between 1 and 60);

alter table public.encrypted_messages
  drop constraint if exists encrypted_messages_ciphertext_size;
alter table public.encrypted_messages
  add constraint encrypted_messages_ciphertext_size
  check (char_length(ciphertext) between 1 and 8000);

alter table public.encrypted_messages
  drop constraint if exists encrypted_messages_iv_size;
alter table public.encrypted_messages
  add constraint encrypted_messages_iv_size
  check (iv is null or char_length(iv) <= 64);

create index if not exists encrypted_messages_user_created_idx
  on public.encrypted_messages (user_id, created_at desc);

alter table public.encrypted_messages enable row level security;

drop policy if exists "messages select own" on public.encrypted_messages;
create policy "messages select own" on public.encrypted_messages
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "messages insert own" on public.encrypted_messages;
create policy "messages insert own" on public.encrypted_messages
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "messages delete own" on public.encrypted_messages;
create policy "messages delete own" on public.encrypted_messages
  for delete to authenticated using (auth.uid() = user_id);

-- No update policy: a saved ciphertext is immutable once written.

grant select, insert, delete on public.encrypted_messages to authenticated;
revoke all on public.encrypted_messages from anon;
revoke update on public.encrypted_messages from authenticated;
revoke truncate on public.encrypted_messages from authenticated;
