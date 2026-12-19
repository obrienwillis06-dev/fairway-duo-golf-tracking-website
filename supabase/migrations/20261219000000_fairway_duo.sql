-- Fairway Duo — Supabase schema
-- Run this once in your Supabase project's SQL editor (or with `supabase db push`).
-- Every table has row-level security: people only ever see their own profile,
-- teammates' profiles, and the data of teams they belong to.

-- ---------- Profiles (one per sign-up) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default '',
  role text not null default 'Guest' check (role in ('Father', 'Son', 'Guest')),
  ga_handicap numeric check (ga_handicap is null or (ga_handicap >= -10 and ga_handicap <= 54)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Teams (a shared Ambrose team) ----------
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid not null default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id uuid not null references public.teams on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index if not exists team_members_user_idx on public.team_members (user_id);

create table if not exists public.team_invites (
  code text primary key,
  team_id uuid not null references public.teams on delete cascade,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid references auth.users on delete set null,
  used_at timestamptz
);

-- ---------- Team data: courses, rounds, settings ----------
-- One row per document, the same shape the app uses everywhere:
--   courses/<id>, rounds/<id>, settings/app
create table if not exists public.docs (
  team_id uuid not null references public.teams on delete cascade,
  path text not null check (path ~ '^(courses|rounds|settings)/[A-Za-z0-9_.~:@+-]{1,120}$'),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users on delete set null,
  primary key (team_id, path)
);

-- ---------- Helpers ----------
create or replace function public.is_team_member(t uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where team_id = t and user_id = auth.uid());
$$;

create or replace function public.shares_team_with(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.team_members a join public.team_members b on a.team_id = b.team_id
    where a.user_id = auth.uid() and b.user_id = other);
$$;

create or replace function public.jsonb_deep_merge(a jsonb, b jsonb)
returns jsonb language sql immutable as $$
  select case
    when jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then (
      select coalesce(jsonb_object_agg(k,
        case when a ? k and b ? k then public.jsonb_deep_merge(a -> k, b -> k)
             when b ? k then b -> k else a -> k end), '{}'::jsonb)
      from (select jsonb_object_keys(a) as k union select jsonb_object_keys(b)) keys)
    else b end;
$$;

-- Merge a partial update into an existing document (nested objects merge, everything else replaces).
create or replace function public.merge_doc(p_team uuid, p_path text, p_patch jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  update public.docs set data = public.jsonb_deep_merge(data, p_patch), updated_at = now(), updated_by = auth.uid()
   where team_id = p_team and path = p_path;
  if not found then
    raise exception 'document % not found', p_path using errcode = 'P0002';
  end if;
end $$;

create or replace function public.create_team(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into public.teams (name, created_by) values (coalesce(nullif(trim(p_name), ''), 'Our team'), auth.uid()) returning id into t;
  insert into public.team_members (team_id, user_id, role) values (t, auth.uid(), 'owner');
  return t;
end $$;

create or replace function public.create_invite(p_team uuid)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.is_team_member(p_team) then raise exception 'not a member of this team' using errcode = '42501'; end if;
  c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into public.team_invites (code, team_id, created_by) values (c, p_team, auth.uid());
  return c;
end $$;

create or replace function public.accept_invite(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare inv public.team_invites;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into inv from public.team_invites where code = upper(trim(p_code)) for update;
  if not found then raise exception 'That invite code does not exist.' using errcode = 'P0002'; end if;
  if public.is_team_member(inv.team_id) then return inv.team_id; end if;
  if inv.used_by is not null then raise exception 'That invite code has already been used.' using errcode = 'P0001'; end if;
  if inv.expires_at < now() then raise exception 'That invite code has expired. Ask for a new one.' using errcode = 'P0001'; end if;
  insert into public.team_members (team_id, user_id, role) values (inv.team_id, auth.uid(), 'member');
  update public.team_invites set used_by = auth.uid(), used_at = now() where code = inv.code;
  return inv.team_id;
end $$;

-- Create a profile automatically for every new account.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- Row-level security ----------
alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;
alter table public.docs enable row level security;

drop policy if exists "profiles read own or teammates" on public.profiles;
create policy "profiles read own or teammates" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_team_with(id));
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert to authenticated with check (id = auth.uid());

drop policy if exists "teams read if member" on public.teams;
create policy "teams read if member" on public.teams for select to authenticated using (public.is_team_member(id));
drop policy if exists "teams rename if member" on public.teams;
create policy "teams rename if member" on public.teams for update to authenticated
  using (public.is_team_member(id)) with check (public.is_team_member(id));

drop policy if exists "members read team" on public.team_members;
create policy "members read team" on public.team_members for select to authenticated using (public.is_team_member(team_id));
drop policy if exists "members leave" on public.team_members;
create policy "members leave" on public.team_members for delete to authenticated using (user_id = auth.uid());

drop policy if exists "invites read if member" on public.team_invites;
create policy "invites read if member" on public.team_invites for select to authenticated using (public.is_team_member(team_id));
drop policy if exists "invites delete if member" on public.team_invites;
create policy "invites delete if member" on public.team_invites for delete to authenticated using (public.is_team_member(team_id));

drop policy if exists "docs read" on public.docs;
create policy "docs read" on public.docs for select to authenticated using (public.is_team_member(team_id));
drop policy if exists "docs insert" on public.docs;
create policy "docs insert" on public.docs for insert to authenticated with check (public.is_team_member(team_id));
drop policy if exists "docs update" on public.docs;
create policy "docs update" on public.docs for update to authenticated using (public.is_team_member(team_id)) with check (public.is_team_member(team_id));
drop policy if exists "docs delete" on public.docs;
create policy "docs delete" on public.docs for delete to authenticated using (public.is_team_member(team_id));

revoke all on function public.create_team(text), public.create_invite(uuid), public.accept_invite(text), public.merge_doc(uuid, text, jsonb) from public, anon;
grant execute on function public.create_team(text), public.create_invite(uuid), public.accept_invite(text), public.merge_doc(uuid, text, jsonb) to authenticated;

-- ---------- Live sync between phones ----------
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; when undefined_object then null;
end $$;
