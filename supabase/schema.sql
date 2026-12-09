-- GameDay Tracker database. Run in the Supabase SQL Editor.
-- Safe to run more than once.

-- 1. Keep-alive: Vercel calls keep_alive() daily so the free project never pauses.
create table if not exists public.keep_alive (
  id integer primary key default 1 check (id = 1),
  pinged_at timestamptz not null default now()
);
alter table public.keep_alive enable row level security;

create or replace function public.keep_alive()
returns timestamptz
language sql
security definer
set search_path = public
as $$
  insert into public.keep_alive (id, pinged_at) values (1, now())
  on conflict (id) do update set pinged_at = excluded.pinged_at
  returning pinged_at;
$$;
grant execute on function public.keep_alive() to anon, authenticated;

-- 2. Profiles (Use Case 1): display name and fantasy scoring format per user.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  scoring_format text not null default 'ppr' check (scoring_format in ('standard', 'half_ppr', 'ppr')),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
grant select, insert, update on table public.profiles to authenticated;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile" on public.profiles
  for select to authenticated using (auth.uid() = id);
drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Create a profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, scoring_format)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'scoring_format', 'ppr')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Follows (Use Case 3): the players each user follows. ESPN player ID, so trades don't break it.
create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  player_id text not null,
  name text not null,
  team text,
  position text,
  headshot text,
  created_at timestamptz not null default now(),
  unique (user_id, player_id)
);
alter table public.follows enable row level security;
grant select, insert, delete on table public.follows to authenticated;

drop policy if exists "Users can view their own follows" on public.follows;
create policy "Users can view their own follows" on public.follows
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can follow players" on public.follows;
create policy "Users can follow players" on public.follows
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can unfollow players" on public.follows;
create policy "Users can unfollow players" on public.follows
  for delete to authenticated using (auth.uid() = user_id);
