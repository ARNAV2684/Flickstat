-- 0140: every chance this club created, with where it came from and what
-- became of it.
--
-- ─────────────────────────────────────────────────────────────────────────
-- WHAT THE OLD FIELD GAVE US
--
-- get_team_analytics.chance_creation returns {x, y, event_type} per key pass
-- and nothing else. The event_type is a distinction without a difference:
-- is_key_pass and is_shot_assist are set on exactly the same rows (1325 and
-- 1325, overlapping completely, across LaLiga this season), so every chance
-- is labelled 'shot_assist' and the other branch is dead code.
--
-- The redesigned card needs the creator, the minute, the opponent, what the
-- shot did, and whether it came from open play or a set piece. None of that
-- is in there.
--
-- ─────────────────────────────────────────────────────────────────────────
-- FINDING THE SHOT A KEY PASS CREATED
--
-- WhoScored does not link a pass to the shot it set up, but whoscored_event_id
-- is {match}_{sequence}, so the shot is findable: the first shot by the same
-- team within the next four events and the same or following minute.
--
-- Measured on LaLiga this season: 1317 of 1325 key passes resolve to a shot,
-- which is 99.4%. The window needs to be four rather than one because an
-- aerial duel or a challenge often sits between the cross and the header:
-- taking only the next event would resolve 81%.
--
-- ─────────────────────────────────────────────────────────────────────────
-- OPEN PLAY OR SET PIECE COMES FROM UNDERSTAT
--
-- WhoScored stores no qualifiers, so nothing in that feed says a chance began
-- with a corner. Understat records `situation` on every shot, and xg with it.
--
-- The obvious bridge, Understat's own assist column, is useless here:
-- assisted_by_id_us is NULL on all 1855 shots, because our scraper does not
-- populate it. So the bridge runs through the SHOOTER instead, matching the
-- WhoScored shot to the Understat shot on match, player and minute.
--
-- 1300 of the 1317 shots bridge, which is 98.7%, and 98.1% of key passes end
-- to end. The rest keep their position, creator and outcome and simply have
-- no situation: they are counted in the totals and excluded from the open
-- play and set piece filters rather than being guessed into one.
--
-- xg rides along, because twenty chances worth 0.08 each is a different
-- season from twenty worth 0.30, and the card should be able to say which.
--
-- ─────────────────────────────────────────────────────────────────────────
-- THE OWN HALF IS NOT DISCARDED
--
-- 7% of key passes are played from inside the club's own half, some from as
-- deep as x = 3.3. The card draws the attacking half, which is the right
-- frame for chance creation, so the component's bottom band is defined as
-- "halfway or deeper" and absorbs them. Nothing vanishes off the bottom of
-- the pitch without being counted.

create or replace function public.get_team_chance_creation(
  p_lens_team_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  v_cc text;
  v_yr integer;
  v_ws_names text[];
  v_result jsonb;
begin
  select coalesce(p_competition_code, d.competition_code),
         coalesce(p_season_start_year, d.season_start_year)
  into v_cc, v_yr
  from team_default_scope(p_lens_team_id) d;

  select array_agg(distinct te.provider_name)
  into v_ws_names
  from team_external_ids te
  where te.lens_team_id = p_lens_team_id
    and te.provider = 'whoscored'
    and te.provider_name is not null;

  with ms as (
    select
      m.lens_match_id,
      max(case when x.provider = 'whoscored' then x.external_id end) as ws_id,
      max(case when x.provider = 'understat' then x.external_id end) as us_id,
      m.match_date,
      m.home_team,
      m.away_team,
      (m.home_team = any(v_ws_names)) as we_are_home,
      lower(regexp_replace(m.home_team, '\s+', '-', 'g')) || '-vs-' ||
        lower(regexp_replace(m.away_team, '\s+', '-', 'g')) || '-' ||
        m.match_date::text as match_slug
    from matches m
    join competitions c on c.competition_id = m.competition_id
    join seasons s on s.season_id = m.season_id
    join match_external_ids x on x.lens_match_id = m.lens_match_id
    where c.code = v_cc
      and s.start_year = v_yr
      and m.home_score is not null
      and (m.home_team = any(v_ws_names) or m.away_team = any(v_ws_names))
    group by m.lens_match_id, m.match_date, m.home_team, m.away_team
  ),
  kp as (
    select
      ms.lens_match_id, ms.ws_id, ms.us_id, ms.we_are_home, ms.match_slug,
      case when ms.we_are_home then ms.away_team else ms.home_team end as opponent,
      e.whoscored_event_id,
      split_part(e.whoscored_event_id, '_', 2)::int as seq,
      e.minute, e.x, e.y, e.team_name_ws,
      pc.lens_player_id as creator_id
    from ms
    join raw_whoscored_events_players e
      on e.match_id_ws = ms.ws_id
     and e.is_key_pass
     and e.team_name_ws = any(v_ws_names)
     and e.x is not null and e.y is not null
    left join player_external_ids pc
      on pc.provider = 'whoscored' and pc.external_id = e.player_id_ws
  ),
  -- The shot each key pass created. See the note above on the four-event
  -- window; distinct on takes the first one in sequence.
  shot as (
    select distinct on (kp.whoscored_event_id)
      kp.whoscored_event_id,
      s.event_type,
      s.minute as shot_minute,
      ps.lens_player_id as shooter_id
    from kp
    join raw_whoscored_events_players s
      on s.match_id_ws = kp.ws_id
     and s.team_name_ws = kp.team_name_ws
     and s.event_type in ('Goal', 'SavedShot', 'MissedShots', 'ShotOnPost')
     and split_part(s.whoscored_event_id, '_', 2)::int between kp.seq + 1 and kp.seq + 4
     and s.minute between kp.minute and kp.minute + 1
    left join player_external_ids ps
      on ps.provider = 'whoscored' and ps.external_id = s.player_id_ws
    order by kp.whoscored_event_id, split_part(s.whoscored_event_id, '_', 2)::int
  )
  ,
  -- Everything joined up, before the strings get interned below.
  rows as (
    select
      kp.x, kp.y, kp.minute,
      pl.name as creator,
      case shot.event_type
        when 'Goal' then 'goal'
        when 'SavedShot' then 'on'
        when 'MissedShots' then 'off'
        -- Woodwork is not on target by the usual convention.
        when 'ShotOnPost' then 'off'
      end as outcome,
      us.situation,
      us.xg,
      kp.opponent, kp.we_are_home, kp.match_slug,
      kp.lens_match_id
    from kp
    left join shot on shot.whoscored_event_id = kp.whoscored_event_id
    left join players pl on pl.lens_player_id = kp.creator_id
    left join lateral (
      select u.situation, round(u.xg::numeric, 3) as xg
      from raw_understat_shots_players u
      left join player_external_ids pu
        on pu.provider = 'understat' and pu.external_id = u.player_id_us
      where u.match_id_us = kp.us_id
        and pu.lens_player_id = shot.shooter_id
        and abs(u.minute - shot.shot_minute) <= 1
      limit 1
    ) us on true
  ),
  -- THE STRINGS ARE INTERNED, which is most of the payload. The opponent,
  -- venue and slug repeat on every chance in a match, and a handful of
  -- creators account for most of a season: carried inline they were 25 KB
  -- for seven games and about 140 KB by May. As two lookup lists plus an
  -- index per chance it is roughly a third of that.
  match_list as (
    select row_number() over (order by lens_match_id) - 1 as idx,
           lens_match_id, opponent, we_are_home, match_slug
    from (select distinct lens_match_id, opponent, we_are_home, match_slug from rows) d
  ),
  creator_list as (
    select row_number() over (order by creator) - 1 as idx, creator
    from (select distinct creator from rows where creator is not null) d
  )
  select jsonb_build_object(
    'matches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'opponent', opponent, 'is_home', we_are_home, 'match_slug', match_slug
      ) order by idx) from match_list), '[]'::jsonb),
    'creators', coalesce((
      select jsonb_agg(creator order by idx) from creator_list), '[]'::jsonb),
    'chances', coalesce((
      select jsonb_agg(jsonb_build_object(
        'x', r.x, 'y', r.y, 'minute', r.minute,
        'c', cl.idx, 'm', ml.idx,
        'outcome', r.outcome, 'situation', r.situation, 'xg', r.xg
      ) order by ml.idx, r.minute)
      from rows r
      join match_list ml on ml.lens_match_id = r.lens_match_id
      left join creator_list cl on cl.creator = r.creator
    ), '[]'::jsonb)
  )
  into v_result;

  return v_result;
end;
$function$;

grant execute on function public.get_team_chance_creation(uuid, text, integer)
  to anon, authenticated, service_role;
