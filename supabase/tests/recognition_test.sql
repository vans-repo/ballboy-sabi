-- Player stats (Founding Fan, Called It, picking run, points for levels) and
-- squads. Run after the migrations on a fresh database (run_db_tests.sh).
-- Raises an exception if any check fails.
\set ON_ERROR_STOP on
set client_min_messages = warning;

begin;

-- Fans Ada, Bayo and Chi sign up in that order; an admin and The Ballboy too.
insert into auth.users (id, email, raw_user_meta_data) values
  ('bcbcbcbc-0000-0000-0000-00000000000a', 'admin@rec.invalid', '{"display_name":"Rec Admin"}'),
  ('bcbcbcbc-0000-0000-0000-000000000001', 'ada@rec.invalid', '{"display_name":"Rec Ada"}'),
  ('bcbcbcbc-0000-0000-0000-000000000002', 'bayo@rec.invalid', '{"display_name":"Rec Bayo"}'),
  ('bcbcbcbc-0000-0000-0000-000000000003', 'chi@rec.invalid', '{"display_name":"Rec Chi"}'),
  ('bcbcbcbc-0000-0000-0000-0000000000bb', 'ballboy@rec.invalid', '{"display_name":"Rec Ballboy"}');
update public.profiles set role = 'admin' where id = 'bcbcbcbc-0000-0000-0000-00000000000a';
update public.profiles set role = 'system' where id = 'bcbcbcbc-0000-0000-0000-0000000000bb';

-- A season with four matchdays. 1 to 3 are over; 4 is in progress: match 41
-- has kicked off, match 42 hasn't.
insert into public.seasons (id, label, start_date, end_date, is_current)
values ('6c000000-0000-0000-0000-000000000001', '2041/42', '2041-08-01', '2042-07-31', false);
insert into public.teams (id, name, code, slug) values
  ('6c000000-0000-0000-0000-000000000021', 'Rec Home', 'RCH', 'rec-home'),
  ('6c000000-0000-0000-0000-000000000022', 'Rec Away', 'RCA', 'rec-away');
insert into public.matchdays (id, season_id, number)
select ('6c000000-0000-0000-0000-00000000010' || n)::uuid, '6c000000-0000-0000-0000-000000000001', n
from generate_series(1, 4) n;
insert into public.matches (id, season_id, matchday_id, home_team_id, away_team_id, kickoff_at) values
  ('6c000000-0000-0000-0000-000000000011', '6c000000-0000-0000-0000-000000000001', '6c000000-0000-0000-0000-000000000101',
   '6c000000-0000-0000-0000-000000000021', '6c000000-0000-0000-0000-000000000022', now() - interval '21 days'),
  ('6c000000-0000-0000-0000-000000000021', '6c000000-0000-0000-0000-000000000001', '6c000000-0000-0000-0000-000000000102',
   '6c000000-0000-0000-0000-000000000021', '6c000000-0000-0000-0000-000000000022', now() - interval '14 days'),
  ('6c000000-0000-0000-0000-000000000031', '6c000000-0000-0000-0000-000000000001', '6c000000-0000-0000-0000-000000000103',
   '6c000000-0000-0000-0000-000000000021', '6c000000-0000-0000-0000-000000000022', now() - interval '7 days'),
  ('6c000000-0000-0000-0000-000000000041', '6c000000-0000-0000-0000-000000000001', '6c000000-0000-0000-0000-000000000104',
   '6c000000-0000-0000-0000-000000000021', '6c000000-0000-0000-0000-000000000022', now() - interval '2 hours'),
  ('6c000000-0000-0000-0000-000000000042', '6c000000-0000-0000-0000-000000000001', '6c000000-0000-0000-0000-000000000104',
   '6c000000-0000-0000-0000-000000000021', '6c000000-0000-0000-0000-000000000022', now() + interval '1 day');

-- Every match: 65% / 26% / 9%, frozen before kick-off. Points: home 2, draw 4, away 10.
insert into public.model_runs (id, trigger, status) values ('6c000000-0000-0000-0000-000000000005', 'manual', 'done');
insert into public.predictions (match_id, model_run_id, p_home, p_draw, p_away, xg_home, xg_away, top_scores, reasons, created_at)
select id, '6c000000-0000-0000-0000-000000000005', 0.65, 0.26, 0.09, 1.8, 0.7, '[]', '[]', kickoff_at - interval '1 day'
from public.matches where season_id = '6c000000-0000-0000-0000-000000000001';

-- Ada picks matchdays 1-3 (not 4 yet); Bayo 1, 3 and 4; Chi 1 and 2.
insert into public.picks (user_id, match_id, outcome) values
  ('bcbcbcbc-0000-0000-0000-000000000001', '6c000000-0000-0000-0000-000000000011', 'away'),
  ('bcbcbcbc-0000-0000-0000-000000000001', '6c000000-0000-0000-0000-000000000021', 'draw'),
  ('bcbcbcbc-0000-0000-0000-000000000001', '6c000000-0000-0000-0000-000000000031', 'home'),
  ('bcbcbcbc-0000-0000-0000-000000000002', '6c000000-0000-0000-0000-000000000011', 'home'),
  ('bcbcbcbc-0000-0000-0000-000000000002', '6c000000-0000-0000-0000-000000000031', 'home'),
  ('bcbcbcbc-0000-0000-0000-000000000002', '6c000000-0000-0000-0000-000000000041', 'home'),
  ('bcbcbcbc-0000-0000-0000-000000000003', '6c000000-0000-0000-0000-000000000011', 'home'),
  ('bcbcbcbc-0000-0000-0000-000000000003', '6c000000-0000-0000-0000-000000000021', 'home');

-- Results: away win, draw, home win, home win. Scoring runs on the update.
update public.matches set status = 'played', home_goals = 0, away_goals = 1 where id = '6c000000-0000-0000-0000-000000000011';
update public.matches set status = 'played', home_goals = 1, away_goals = 1 where id = '6c000000-0000-0000-0000-000000000021';
update public.matches set status = 'played', home_goals = 2, away_goals = 0 where id = '6c000000-0000-0000-0000-000000000031';
update public.matches set status = 'played', home_goals = 1, away_goals = 0 where id = '6c000000-0000-0000-0000-000000000041';

create temp table checks (label text, passed boolean, detail text);
grant all on checks to anon, authenticated;
create function pg_temp.check(label text, got text, want text) returns void language sql as $$
  insert into checks values (label, got is not distinct from want, 'got ' || coalesce(got, 'null') || ', want ' || coalesce(want, 'null'))
$$;
-- founding/total/called/run for one player. Fans from earlier tests sign up
-- first, so founding numbers are shown relative to Ada's (Ada = 1).
create function pg_temp.stats(u text) returns text language sql as $$
  select coalesce((founding_number - (select founding_number - 1 from public.player_stats('6c000000-0000-0000-0000-000000000001')
                                       where user_id = 'bcbcbcbc-0000-0000-0000-000000000001'))::text, '-')
         || '/' || total_points || '/' || called_it || '/' || run
  from public.player_stats('6c000000-0000-0000-0000-000000000001') where user_id = u::uuid
$$;

select pg_temp.check('Ada is the next Founding Fan after every earlier fan',
  (select founding_number::text from public.player_stats('6c000000-0000-0000-0000-000000000001')
   where user_id = 'bcbcbcbc-0000-0000-0000-000000000001'),
  (select (count(*) - 2)::text from public.profiles where role = 'fan' and not banned));
select pg_temp.check('Ada: founding 1, 10+4+2 points, 2 Called It, run 3 (matchday 4 not counted yet)',
  pg_temp.stats('bcbcbcbc-0000-0000-0000-000000000001'), '1/16/2/3');
select pg_temp.check('Bayo: founding 2, 2+2 points, run 2 (missed matchday 2)',
  pg_temp.stats('bcbcbcbc-0000-0000-0000-000000000002'), '2/4/0/2');
select pg_temp.check('Chi: founding 3, run 0 (missed matchday 3)',
  pg_temp.stats('bcbcbcbc-0000-0000-0000-000000000003'), '3/0/0/0');
select pg_temp.check('admin has no Founding Fan number',
  pg_temp.stats('bcbcbcbc-0000-0000-0000-00000000000a'), '-/0/0/0');
select pg_temp.check('The Ballboy has no Founding Fan number',
  pg_temp.stats('bcbcbcbc-0000-0000-0000-0000000000bb'), '-/0/0/0');

-- Ada picks the matchday 4 match that hasn't kicked off: still private, run unchanged.
insert into public.picks (user_id, match_id, outcome)
values ('bcbcbcbc-0000-0000-0000-000000000001', '6c000000-0000-0000-0000-000000000042', 'home');
select pg_temp.check('a pick before kick-off is not counted yet',
  pg_temp.stats('bcbcbcbc-0000-0000-0000-000000000001'), '1/16/2/3');

-- A banned fan drops out of the stats.
update public.profiles set banned = true where id = 'bcbcbcbc-0000-0000-0000-000000000003';
select pg_temp.check('banned fan left out', pg_temp.stats('bcbcbcbc-0000-0000-0000-000000000003'), null);
update public.profiles set banned = false where id = 'bcbcbcbc-0000-0000-0000-000000000003';

-- Favourite club: a fan sets their own; it shows in public_profiles.
set local role authenticated;
set local request.jwt.claims = '{"sub":"bcbcbcbc-0000-0000-0000-000000000001","role":"authenticated"}';
update public.profiles set favourite_team_id = '6c000000-0000-0000-0000-000000000021'
  where id = 'bcbcbcbc-0000-0000-0000-000000000001';
select pg_temp.check('fan sets a favourite club',
  (select favourite_team_id::text from public.public_profiles where id = 'bcbcbcbc-0000-0000-0000-000000000001'),
  '6c000000-0000-0000-0000-000000000021');

-- --- Squads ----------------------------------------------------------------
-- Ada (still signed in) starts a squad.
create temp table squad_code as select public.create_squad('Office') as code;
select pg_temp.check('create_squad returns an 8-character code',
  (select (code ~ '^[0-9a-f]{8}$')::text from squad_code), 'true');

do $$
begin
  perform public.create_squad('x');
  insert into checks values ('a one-letter name is refused', false, 'it was saved');
exception when check_violation then
  insert into checks values ('a one-letter name is refused', true, '');
end;
$$;

do $$
begin
  perform count(*) from public.squads;
  insert into checks values ('fans cannot read the squads table directly', false, 'it was read');
exception when insufficient_privilege then
  insert into checks values ('fans cannot read the squads table directly', true, '');
end;
$$;

-- Bayo joins twice (the second does nothing).
set local request.jwt.claims = '{"sub":"bcbcbcbc-0000-0000-0000-000000000002","role":"authenticated"}';
select public.join_squad((select code from squad_code));
select public.join_squad(upper((select code from squad_code)));

do $$
begin
  perform public.join_squad('00000000');
  insert into checks values ('a wrong code is refused', false, 'it joined');
exception when raise_exception then
  insert into checks values ('a wrong code is refused', true, '');
end;
$$;

-- A guest can't use squads.
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
begin
  perform public.create_squad('Guests');
  insert into checks values ('guests cannot start a squad', false, 'it was saved');
exception when insufficient_privilege then
  insert into checks values ('guests cannot start a squad', true, '');
end;
$$;
reset role;

select pg_temp.check('the squad has two members',
  (select count(*)::text from public.squad_members m join public.squads s on s.id = m.squad_id
   where s.code = (select code from squad_code)), '2');

-- Ada leaves; then Bayo, the last one, leaves and the squad closes.
set local role authenticated;
set local request.jwt.claims = '{"sub":"bcbcbcbc-0000-0000-0000-000000000001","role":"authenticated"}';
select public.leave_squad((select code from squad_code));
set local request.jwt.claims = '{"sub":"bcbcbcbc-0000-0000-0000-000000000002","role":"authenticated"}';
select public.leave_squad((select code from squad_code));
reset role;
select pg_temp.check('the last one out closes the squad',
  (select count(*)::text from public.squads where code = (select code from squad_code)), '0');

do $$
declare
  bad text;
  n integer;
begin
  select count(*) into n from checks;
  select string_agg(label || ' (' || detail || ')', E'\n  ') into bad from checks where not passed;
  if bad is not null then
    raise exception E'Recognition checks failed:\n  %', bad;
  end if;
  raise warning 'All % recognition checks passed', n;
end;
$$;

rollback;
