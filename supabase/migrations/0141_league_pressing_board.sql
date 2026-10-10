-- 0141: PPDA for clubs, beside press height.
--
-- ─────────────────────────────────────────────────────────────────────────
-- WHY BOTH, AND NOT JUST THE ONE WE ALREADY HAD
--
-- The club pages have only ever had press height: the mean x of a team's
-- successful defensive actions. It answers WHERE a side defends. It says
-- nothing about how hard they go once they are there.
--
-- PPDA is the other half: opponent passes in their own build-up zone divided
-- by our defensive actions in theirs. Low means the opponent cannot string
-- passes together before being engaged. The World Cup pages have had it since
-- 0040; the club pages never did.
--
-- THEY ARE NOT THE SAME METRIC WEARING A DIFFERENT HAT. Measured across
-- LaLiga this season, the two rankings correlate at only 0.428, the biggest
-- gap is THIRTEEN places, and four clubs sit eight or more places apart:
--
--   Real Madrid        2nd for height, 15th for PPDA   high line, patient
--   Levante            6th for height, 18th for PPDA   high line, passive
--   Racing Santander  17th for height,  4th for PPDA   deep but combative
--   Rayo Vallecano    13th for height,  3rd for PPDA   deep but combative
--
-- A card showing one of them would call Real Madrid an aggressive pressing
-- side and Racing a passive one, and be wrong about both. So the board
-- carries the pair and lets them disagree on screen.
--
-- ─────────────────────────────────────────────────────────────────────────
-- THE DEFINITION MATCHES THE WORLD CUP ONE
--
-- Opponent passes with x <= 60 over own Tackle/Interception/Foul/Challenge
-- with x >= 40, exactly as 0040 computes it for nations, so a number here
-- means the same thing as a number there. WhoScored x is always from the
-- acting team's own point of view, which is what makes the two thresholds
-- describe the same strip of grass from either side.
--
-- ─────────────────────────────────────────────────────────────────────────
-- PERFORMANCE: AGGREGATE ONCE, THEN JOIN
--
-- The obvious shape, joining the event table once per side of each match,
-- reads every event twice and spills the sort to disk: 2.3 seconds. Counting
-- per (match, team) in ONE pass and then joining those 138 small rows to the
-- fixture list is 107 ms.
--
-- Teams are matched through team_external_ids rather than by string equality
-- on matches.home_team, because the two do not always agree: 'Deportivo de A
-- Coruna' in the fixture list is 'Deportivo' in the event feed. Comparing the
-- strings silently dropped two clubs from the board. Safe to join on
-- provider_name now that 0138 removed the duplicate alias rows.

create or replace function public.get_league_pressing_board(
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
  v_result jsonb;
begin
  select coalesce(p_competition_code, d.competition_code),
         coalesce(p_season_start_year, d.season_start_year)
  into v_cc, v_yr
  from team_default_scope(p_lens_team_id) d;

  with per_mt as (
    select e.match_id_ws, te.lens_team_id as tid,
      count(*) filter (where e.event_type = 'Pass' and e.x <= 60) as build_passes,
      count(*) filter (
        where e.event_type in ('Tackle', 'Interception', 'Foul', 'Challenge')
          and e.x >= 40
      ) as press_actions
    from raw_whoscored_events_players e
    join team_external_ids te
      on te.provider = 'whoscored' and te.provider_name = e.team_name_ws
    where e.competition_code = v_cc and e.season_start_year = v_yr
    group by 1, 2
  ),
  pairs as (
    select
      x.external_id as ws_id,
      (select te.lens_team_id from team_external_ids te
        where te.provider = 'whoscored' and te.provider_name = m.home_team limit 1) as home_tid,
      (select te.lens_team_id from team_external_ids te
        where te.provider = 'whoscored' and te.provider_name = m.away_team limit 1) as away_tid
    from matches m
    join competitions c on c.competition_id = m.competition_id
    join seasons s on s.season_id = m.season_id
    join match_external_ids x
      on x.lens_match_id = m.lens_match_id and x.provider = 'whoscored'
    where c.code = v_cc and s.start_year = v_yr and m.home_score is not null
  ),
  sides as (
    select ws_id, home_tid as tid, away_tid as opp from pairs
    union all
    select ws_id, away_tid, home_tid from pairs
  ),
  ppda as (
    select
      sd.tid,
      count(*)::int as matches,
      sum(opp.build_passes)::int as opp_passes,
      sum(own.press_actions)::int as own_actions,
      round(sum(opp.build_passes)::numeric / nullif(sum(own.press_actions), 0), 2) as ppda
    from sides sd
    join per_mt own on own.match_id_ws = sd.ws_id and own.tid = sd.tid
    join per_mt opp on opp.match_id_ws = sd.ws_id and opp.tid = sd.opp
    group by sd.tid
  ),
  board as (
    select
      p.tid, p.ppda, p.matches, p.opp_passes, p.own_actions,
      -- x is 0 to 100 along the pitch and a pitch is 105 m. The 105 is the
      -- standard length, not a measurement of any particular ground.
      round(ph.avg_x * 1.05, 1) as press_height,
      rank() over (order by p.ppda asc) as ppda_rank,
      rank() over (order by ph.avg_x desc) as height_rank
    from ppda p
    left join mv_team_press_height ph
      on ph.lens_team_id = p.tid
     and ph.competition_code = v_cc
     and ph.season_start_year = v_yr
    where p.ppda is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'lens_team_id',    t.lens_team_id,
    'name',            t.name,
    'normalized_name', t.normalized_name,
    'badge_url',       t.badge_url,
    'colour_primary',  t.colour_primary,
    'is_focus',        (b.tid = p_lens_team_id),
    'ppda',            b.ppda,
    'ppda_rank',       b.ppda_rank,
    'press_height',    b.press_height,
    'height_rank',     b.height_rank,
    'matches',         b.matches
  ) order by b.ppda), '[]'::jsonb)
  into v_result
  from board b
  join teams t on t.lens_team_id = b.tid;

  return v_result;
end;
$function$;

grant execute on function public.get_league_pressing_board(uuid, text, integer)
  to anon, authenticated, service_role;
