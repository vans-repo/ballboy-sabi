-- Call It recognition, favourite clubs and squads.
--
--  1. Favourite club: profiles.favourite_team_id, shown in public_profiles
--     so the leaderboard can show a club's fans' table.
--  2. player_stats(season): for each player, their Founding Fan number, all-time
--     points (for levels), Called It count this season and picking run.
--  3. Squads: private tables for a group of friends, joined by a code.
--     Only the functions below (and the service role) touch the tables.

-- ---------------------------------------------------------------------------
-- 1. Favourite club. Fans set it themselves (protect_profile_columns allows it).
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column favourite_team_id uuid references public.teams (id) on delete set null;

-- Same view as before plus the favourite club (a new column goes last).
create or replace view public.public_profiles
with (security_invoker = false)
as
select id, display_name, role, created_at, favourite_team_id
from public.profiles
where not banned;

-- ---------------------------------------------------------------------------
-- 2. Player stats for one season.
--  founding_number: order of sign-up among fans (not admins or The Ballboy).
--    The app shows the Founding Fan mark for numbers 1 to 100.
--  total_points: all scored points, all seasons (levels never go down).
--  called_it: this season's correct picks worth 4 points or more, meaning
--    results the Ballboy gave under about a 29% chance.
--  run: matchdays in a row, up to the latest, with at least one pick. The
--    matchday in progress counts only once they've picked in it, so a run
--    isn't lost before its deadline. Only picks on matches that have kicked
--    off are looked at (earlier picks are private).
-- ---------------------------------------------------------------------------
create function public.player_stats(p_season uuid)
returns table (
  user_id uuid,
  founding_number integer,
  total_points integer,
  called_it integer,
  run integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with players as (
    select id, role, created_at from public.public_profiles
  ),
  founding as (
    select id, row_number() over (order by created_at, id)::integer as n
    from players
    where role = 'fan'
  ),
  scored as (
    select k.user_id,
           sum(k.points_awarded)::integer as total_points,
           count(*) filter (
             where m.season_id = p_season and k.points_awarded > 0 and k.points_if_correct >= 4
           )::integer as called_it
    from public.picks k
    join public.matches m on m.id = k.match_id
    where k.points_awarded is not null
    group by k.user_id
  ),
  started as (
    -- This season's matchdays with at least one kick-off so far.
    select m.matchday_id as id, d.number, bool_and(m.kickoff_at <= now()) as all_started
    from public.matches m
    join public.matchdays d on d.id = m.matchday_id
    where m.season_id = p_season and m.status <> 'cancelled'
    group by m.matchday_id, d.number
    having min(m.kickoff_at) <= now()
  ),
  picked as (
    select distinct k.user_id, m.matchday_id
    from public.picks k
    join public.matches m on m.id = k.match_id
    where m.season_id = p_season and m.kickoff_at <= now()
  ),
  grid as (
    select u.user_id, s.number, s.all_started, (p.user_id is not null) as did
    from (select distinct picked.user_id from picked) u
    cross join started s
    left join picked p on p.user_id = u.user_id and p.matchday_id = s.id
  ),
  counted as (
    select g.*
    from grid g
    where g.did or g.all_started or g.number < (select max(number) from started)
  ),
  runs as (
    select x.user_id,
           count(*) filter (where x.did and x.number > coalesce(x.last_miss, -1))::integer as run
    from (
      select c.*, max(c.number) filter (where not c.did) over (partition by c.user_id) as last_miss
      from counted c
    ) x
    group by x.user_id
  )
  select p.id, f.n, coalesce(s.total_points, 0), coalesce(s.called_it, 0), coalesce(r.run, 0)
  from players p
  left join founding f on f.id = p.id
  left join scored s on s.user_id = p.id
  left join runs r on r.user_id = p.id;
$$;
grant execute on function public.player_stats(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Squads. A squad is a name and a share code; its table is the members'
-- season points. Anyone with the code can see the squad page and join.
-- ---------------------------------------------------------------------------
create table public.squads (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[0-9a-f]{8}$'),
  name text not null
    check (char_length(btrim(name)) between 2 and 30 and name = btrim(name)),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index squads_owner_idx on public.squads (owner_id);

create table public.squad_members (
  squad_id uuid not null references public.squads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (squad_id, user_id)
);
create index squad_members_user_idx on public.squad_members (user_id);

-- No API access to the tables: fans go through the functions below.
alter table public.squads enable row level security;
alter table public.squad_members enable row level security;
revoke all on public.squads, public.squad_members from anon, authenticated;
grant all on public.squads, public.squad_members to service_role;

-- The signed-in fan, or an error for guests, banned users and The Ballboy.
create function public.squad_player()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null or not exists (
    select 1 from public.profiles where id = uid and not banned and role <> 'system'
  ) then
    raise exception 'Log in to use squads.' using errcode = '42501';
  end if;
  return uid;
end;
$$;
revoke execute on function public.squad_player() from public, anon, authenticated;

-- Start a squad (up to 10 each) and join it. Returns the share code.
create function public.create_squad(p_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.squad_player();
  c text;
  sid uuid;
begin
  if (select count(*) from public.squads where owner_id = uid) >= 10 then
    raise exception 'You can start up to 10 squads.' using errcode = 'P0001';
  end if;
  loop
    c := substr(md5(gen_random_uuid()::text), 1, 8);
    begin
      insert into public.squads (code, name, owner_id)
      values (c, btrim(p_name), uid)
      returning id into sid;
      exit;
    exception when unique_violation then
      -- A code clash: try another.
    end;
  end loop;
  insert into public.squad_members (squad_id, user_id) values (sid, uid);
  return c;
end;
$$;

-- Join by code (up to 20 squads each, 200 members a squad). Safe to repeat.
create function public.join_squad(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.squad_player();
  sid uuid;
begin
  select id into sid from public.squads where code = lower(btrim(p_code));
  if sid is null then
    raise exception 'That squad link doesn''t work. Ask for a new one.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.squad_members where squad_id = sid and user_id = uid) then
    return;
  end if;
  if (select count(*) from public.squad_members where user_id = uid) >= 20 then
    raise exception 'You can be in up to 20 squads.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.squad_members where squad_id = sid) >= 200 then
    raise exception 'This squad is full.' using errcode = 'P0001';
  end if;
  insert into public.squad_members (squad_id, user_id) values (sid, uid);
end;
$$;

-- Leave a squad. The last one out closes it.
create function public.leave_squad(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.squad_player();
  sid uuid;
begin
  select id into sid from public.squads where code = lower(btrim(p_code));
  delete from public.squad_members where squad_id = sid and user_id = uid;
  delete from public.squads s
  where s.id = sid and not exists (select 1 from public.squad_members where squad_id = sid);
end;
$$;

revoke execute on function public.create_squad(text), public.join_squad(text),
  public.leave_squad(text) from public, anon;
grant execute on function public.create_squad(text), public.join_squad(text),
  public.leave_squad(text) to authenticated;
