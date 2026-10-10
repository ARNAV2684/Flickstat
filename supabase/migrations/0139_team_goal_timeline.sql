-- 0139: every goal in a club's season, with its minute and who scored it.
--
-- ─────────────────────────────────────────────────────────────────────────
-- WHY A NEW FUNCTION
--
-- get_team_analytics.goal_timing returns seven band totals and nothing else.
-- The redesigned card draws each goal individually on a 0 to 90+ timeline and
-- lists the goals in whichever band you tap: minute, scorer, opponent, and a
-- way through to that match. None of that is recoverable from a total.
--
-- Small either way: a club has about 38 goals in its matches seven games in
-- and roughly 130 across a season, so this is a few KB.
--
-- ─────────────────────────────────────────────────────────────────────────
-- OWN GOALS COUNT FOR THE OTHER SIDE
--
-- WhoScored files an own goal under the team of the player who scored it.
-- Barcelona 5-2 Rayo Vallecano has Rayo's own goal on Rayo's row, and it is
-- one of Barcelona's five: counting by team_name_ws alone reads that match as
-- 4-3 and hands Barcelona a goal CONCEDED that they in fact benefited from.
-- The old band query did exactly that, so every own goal in the season sat on
-- the wrong side of the chart.
--
-- Validated after the fix in 0138: WhoScored goals reconcile against the
-- stored scores for 69 of 69 LaLiga matches and 50 of 50 Premier League
-- matches this season.
--
-- ─────────────────────────────────────────────────────────────────────────
-- period IS RETURNED, AND THE CARD NEEDS IT
--
-- Minute alone cannot say which half a goal belongs to at the boundary. Five
-- goals this season are first-half stoppage time carrying minutes 46 to 48,
-- and three second-half goals carry minute 45. Banding on the number alone
-- puts all eight in the wrong fifteen-minute window. The banding itself lives
-- in the component's model, so this returns the raw facts: minute and period.

create or replace function public.get_team_goal_timeline(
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
      x.external_id as ws_id,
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
    join match_external_ids x
      on x.lens_match_id = m.lens_match_id and x.provider = 'whoscored'
    where c.code = v_cc
      and s.start_year = v_yr
      and m.home_score is not null
      and (m.home_team = any(v_ws_names) or m.away_team = any(v_ws_names))
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'minute',      e.minute,
      'period',      e.period,
      -- Whether the goal counts FOR this club, own goals flipped.
      'is_for',      case
                       when e.is_own_goal
                         then not (e.team_name_ws = any(v_ws_names))
                       else (e.team_name_ws = any(v_ws_names))
                     end,
      'is_own_goal', coalesce(e.is_own_goal, false),
      'scorer',      pl.name,
      'opponent',    case when ms.we_are_home then ms.away_team else ms.home_team end,
      'is_home',     ms.we_are_home,
      'match_date',  ms.match_date,
      'match_slug',  ms.match_slug
    )
    order by ms.match_date, e.minute, e.second
  ), '[]'::jsonb)
  into v_result
  from ms
  join raw_whoscored_events_players e on e.match_id_ws = ms.ws_id and e.is_goal
  left join player_external_ids pei
    on pei.provider = 'whoscored' and pei.external_id = e.player_id_ws
  left join players pl on pl.lens_player_id = pei.lens_player_id;

  return v_result;
end;
$function$;

grant execute on function public.get_team_goal_timeline(uuid, text, integer)
  to anon, authenticated, service_role;
