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
