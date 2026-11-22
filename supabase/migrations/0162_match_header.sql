-- 0162: everything the redesigned match header shows, in one call.
--
-- The header (Claude Design, Nov 2026) shows, beyond the score: the
-- competition's logo and matchweek, kickoff and venue, the half-time score,
-- each scorer with his photo, each side's league position and last five
-- results, a "game state" strip of who led when, and what the result did to
-- the table ("Barcelona go top, 2 points clear of Real Madrid"). None of it
-- was available to the page. get_match_header returns it as one jsonb.
--
--   matchweek   BSD's round number where the match is bridged to a BSD event
--               (both leagues, from the season fixture list), else FPL's
--               gameweek (Premier League). Null when neither has it (2025/26).
--   venue       The home club's stadium, from TheSportsDB (new column below).
--   goals       get_match_key_events' goals, so own goals sit on the side that
--               benefited exactly as the timeline shows them, plus the half
--               from WhoScored (minute alone cannot tell: first-half stoppage
--               reaches 50', and the second half starts at 45'), the scorer's
--               photo, and a penalty flag from club_shots.
--   ht          Goals scored in the first half, per side.
--   home, away  League position before and after this match, and the last
--               five league results up to and including it (oldest first).
--   table       The league table straight after this match: position, team,
--               points. The header words the table impact from it.
--
-- STANDINGS AT THE TIME OF THE MATCH. "Before" is every league match of the
-- competition-season that kicked off earlier; "after" adds every match that
-- kicked off at the same moment or earlier, so a final day of simultaneous
-- kickoffs lands every team on the table it actually finished on. Ordered
-- exactly as get_league_standings orders the live table: points, goal
-- difference, goals scored. Without a kickoff time (2025/26) the date decides.


-- ─── Venue: the home club's stadium ────────────────────────────────────────
alter table public.raw_thesportsdb_teams
  add column if not exists stadium_tsdb text;

comment on column public.raw_thesportsdb_teams.stadium_tsdb is
  'strStadium from TheSportsDB lookupteam. The match header shows the home club''s as the venue.';


-- ─── The header ─────────────────────────────────────────────────────────────
create or replace function public.get_match_header(p_lens_match_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_match     record;
  v_ws        text;
  v_ts        timestamptz;
  v_result    jsonb;
begin
  select m.lens_match_id, m.home_team, m.away_team, m.home_score, m.away_score,
         m.match_date, m.kickoff_utc, m.competition_id, m.season_id,
         c.code as comp_code, c.name as comp_name, c.short_label as comp_short,
         c.badge_url as comp_badge
    into v_match
    from matches m
    join competitions c on c.competition_id = m.competition_id
   where m.lens_match_id = p_lens_match_id;
  if not found then
    return null;
  end if;

  select external_id into v_ws
    from match_external_ids
   where lens_match_id = p_lens_match_id and provider = 'whoscored'
   limit 1;

  v_ts := coalesce(v_match.kickoff_utc, v_match.match_date::timestamptz + interval '12 hours');

  with
  -- One lens team per name used on this competition-season's matches.
  names as (
    select distinct n.team_name
    from matches m2, lateral (values (m2.home_team), (m2.away_team)) n(team_name)
    where m2.competition_id = v_match.competition_id and m2.season_id = v_match.season_id
  ),
  name_lens as (
    select n.team_name,
           coalesce(
             (select t.lens_team_id from teams t where t.name = n.team_name limit 1),
             (select te.lens_team_id from team_external_ids te
               where te.provider_name = n.team_name order by te.provider limit 1)
           ) as lens_team_id
    from names n
  ),
  -- Every played league match of the season, one row per team.
  played as (
    select coalesce(m2.kickoff_utc, m2.match_date::timestamptz + interval '12 hours') as ts,
           m2.lens_match_id, m2.match_date,
           hl.lens_team_id as home_lens, al.lens_team_id as away_lens,
           m2.home_team, m2.away_team, m2.home_score, m2.away_score
    from matches m2
    join name_lens hl on hl.team_name = m2.home_team
    join name_lens al on al.team_name = m2.away_team
    where m2.competition_id = v_match.competition_id
      and m2.season_id = v_match.season_id
      and m2.home_score is not null and m2.away_score is not null
  ),
  team_rows as (
    select p.ts, p.lens_match_id, p.match_date, p.home_lens as lens_team_id,
           p.away_team as opponent, true as is_home,
           p.home_score as gf, p.away_score as ga
    from played p
    union all
    select p.ts, p.lens_match_id, p.match_date, p.away_lens, p.home_team, false,
           p.away_score, p.home_score
    from played p
  ),
  -- "after": every match up to and including this kickoff. "before": earlier only.
  team_rows_cum_after as (
    select r.lens_team_id,
           case when r.gf > r.ga then 3 when r.gf = r.ga then 1 else 0 end as pts,
           r.gf - r.ga as gd, r.gf as gf
    from team_rows r where r.ts <= v_ts
  ),
  team_rows_cum_before as (
    select r.lens_team_id,
           case when r.gf > r.ga then 3 when r.gf = r.ga then 1 else 0 end as pts,
           r.gf - r.ga as gd, r.gf as gf
    from team_rows r where r.ts < v_ts
  ),
  ranked_after as (
    select a.lens_team_id, sum(a.pts)::int as pts, sum(a.gd)::int as gd, sum(a.gf)::int as gf,
           row_number() over (order by sum(a.pts) desc, sum(a.gd) desc, sum(a.gf) desc)::int as pos
    from team_rows_cum_after a group by 1
  ),
  ranked_before as (
    select b.lens_team_id,
           row_number() over (order by sum(b.pts) desc, sum(b.gd) desc, sum(b.gf) desc)::int as pos
    from team_rows_cum_before b group by 1
  ),
  form as (
    select f.lens_team_id,
           jsonb_agg(jsonb_build_object(
             'r', case when f.gf > f.ga then 'W' when f.gf = f.ga then 'D' else 'L' end,
             'opponent', f.opponent, 'is_home', f.is_home,
             'score', f.gf || '-' || f.ga, 'date', f.match_date
           ) order by f.ts) as items
    from (
      select r.*, row_number() over (partition by r.lens_team_id order by r.ts desc) as rn
      from team_rows r where r.ts <= v_ts
    ) f
    where f.rn <= 5
    group by 1
  ),
  -- Goals, side-corrected by get_match_key_events, with half, photo, penalty.
  key_goals as (
    select e.value as g, e.ordinality as ord
    from jsonb_array_elements(case when v_ws is null then '[]'::jsonb
                                   else get_match_key_events(v_ws) end)
         with ordinality e
    where e.value->>'event_type' = 'Goal'
  ),
  goals as (
    select kg.ord,
           kg.g->>'side' as side,
           (kg.g->>'minute')::int as minute,
           (kg.g->>'second')::int as second,
           kg.g->>'player_name' as player_name,
           kg.g->>'player_slug' as player_slug,
           coalesce((kg.g->>'is_own_goal')::boolean, false) as is_own_goal,
           w.period,
           coalesce(nullif(pl.cutout_url, ''), pl.photo_url) as photo_url,
           exists (
             select 1 from club_shots s
              where s.lens_match_id = p_lens_match_id
                and s.lens_player_id = pe.lens_player_id
                and s.result = 'Goal' and s.situation = 'Penalty'
                and abs(s.minute - (kg.g->>'minute')::int) <= 1
           ) as is_penalty
    from key_goals kg
    left join lateral (
      select e.player_id_ws, e.period
        from raw_whoscored_events_players e
       where e.match_id_ws = v_ws and e.event_type = 'Goal'
         and e.minute = (kg.g->>'minute')::int and e.second = (kg.g->>'second')::int
       limit 1
    ) w on true
    left join player_external_ids pe on pe.provider = 'whoscored' and pe.external_id = w.player_id_ws
    left join players pl on pl.lens_player_id = pe.lens_player_id
  ),
  bsd_round as (
    select (b.raw_payload->>'round_number')::int as rn
      from match_external_ids x
      join raw_bsd_league_matches b on b.bsd_event_id::text = x.external_id
     where x.lens_match_id = p_lens_match_id and x.provider = 'bsd'
     limit 1
  ),
  fpl_round as (
    select f.event_id::int as rn
      from match_external_ids x
      join raw_fpl_fixtures f on f.fixture_id::text = x.external_id
     where x.lens_match_id = p_lens_match_id and x.provider = 'fpl'
     limit 1
  ),
  venue as (
    select r.stadium_tsdb
      from name_lens nl
      join team_external_ids te on te.lens_team_id = nl.lens_team_id and te.provider = 'thesportsdb'
      join raw_thesportsdb_teams r on r.thesportsdb_id = te.external_id
     where nl.team_name = v_match.home_team and r.stadium_tsdb is not null
     limit 1
  ),
  sides as (
    select 'home' as side, (select lens_team_id from name_lens where team_name = v_match.home_team) as lens_team_id
    union all
    select 'away', (select lens_team_id from name_lens where team_name = v_match.away_team)
  )
  select jsonb_build_object(
    'competition', jsonb_build_object('code', v_match.comp_code, 'name', v_match.comp_name,
                                      'short_label', v_match.comp_short, 'badge_url', v_match.comp_badge),
    'matchweek', coalesce((select rn from bsd_round), (select rn from fpl_round)),
    'kickoff_utc', v_match.kickoff_utc,
    'venue', (select stadium_tsdb from venue),
    'ht', case when v_match.home_score is null or v_ws is null then null
               else jsonb_build_object(
                 'home', (select count(*) from goals where side = 'home' and period = 'FirstHalf'),
                 'away', (select count(*) from goals where side = 'away' and period = 'FirstHalf'))
          end,
    'goals', coalesce((select jsonb_agg(jsonb_build_object(
                'side', g.side, 'minute', g.minute, 'second', g.second, 'period', g.period,
                'player_name', g.player_name, 'player_slug', g.player_slug,
                'photo_url', g.photo_url, 'is_own_goal', g.is_own_goal, 'is_penalty', g.is_penalty
              ) order by g.ord) from goals g), '[]'::jsonb),
    'home', (select jsonb_build_object(
                'lens_team_id', s.lens_team_id,
                'position_before', (select pos from ranked_before where lens_team_id = s.lens_team_id),
                'position_after',  (select pos from ranked_after  where lens_team_id = s.lens_team_id),
                'form', coalesce((select items from form where lens_team_id = s.lens_team_id), '[]'::jsonb))
             from sides s where s.side = 'home'),
    'away', (select jsonb_build_object(
                'lens_team_id', s.lens_team_id,
                'position_before', (select pos from ranked_before where lens_team_id = s.lens_team_id),
                'position_after',  (select pos from ranked_after  where lens_team_id = s.lens_team_id),
                'form', coalesce((select items from form where lens_team_id = s.lens_team_id), '[]'::jsonb))
             from sides s where s.side = 'away'),
    'table', coalesce((select jsonb_agg(jsonb_build_object(
                'position', ra.pos, 'lens_team_id', ra.lens_team_id, 'points', ra.pts,
                'name', (select t.name from teams t where t.lens_team_id = ra.lens_team_id)
              ) order by ra.pos) from ranked_after ra), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.get_match_header(uuid) from public;
grant execute on function public.get_match_header(uuid) to anon, authenticated, service_role;

comment on function public.get_match_header(uuid) is
  'Everything the match header shows beyond the score: matchweek, kickoff, venue, half-time score, goals with photos, positions and form at the time of the match, and the table after it. See migration 0162.';
