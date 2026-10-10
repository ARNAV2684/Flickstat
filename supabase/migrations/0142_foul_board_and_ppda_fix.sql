-- 0142: fouls committed, and the PPDA correction that came with finding out
-- what a Foul row actually is.
--
-- ─────────────────────────────────────────────────────────────────────────
-- EVERY FOUL IS IN THE TABLE TWICE
--
-- WhoScored writes two rows for one foul: one for the player who committed
-- it and one for the player who was fouled, each filed under their own team
-- and each with x in their own team's frame. LaLiga this season holds exactly
-- 1701 'Successful' and exactly 1701 'Unsuccessful' Foul rows, and their mean
-- x values are 44.8 and 55.2, which sum to 100 because the two frames are
-- mirror images.
--
-- WHICH ONE IS THE OFFENDER was worth settling rather than assuming, because
-- the naming points the wrong way: it is the UNSUCCESSFUL row. Cards are
-- shown to the fouler, and two independent tests agree:
--
--   per-club correlation with cards   0.830 unsuccessful vs 0.473 successful
--   foul rows sharing a card, same
--   player and minute                  242 unsuccessful vs 13 successful
--
-- ─────────────────────────────────────────────────────────────────────────
-- WHAT THAT BROKE
--
-- 1. mv_team_foul_data counts Foul rows with NO outcome filter, so every
--    club's foul count is double the truth (about 24.7 per match rather than
--    12.3), and its avg_x averages the offender's frame together with the
--    victim's mirrored one, which lands near 50 for everybody and means
--    nothing. The view is left alone here because the World Cup pages read
--    it; the new function below does its own counting.
--
-- 2. get_league_pressing_board, shipped in 0141, counts
--    Tackle/Interception/Foul/Challenge as pressing actions without an
--    outcome filter, so a club was credited with fouls it SUFFERED in the
--    opponent's half as though they were its own defensive work. PPDA came
--    out 25 to 30 per cent too low:
--
--      Barcelona   7.91 -> 10.00
--      Villarreal  8.73 -> 11.77
--      Rayo        9.51 -> 12.38
--
--    The ranking barely moves, but the number is the thing people compare
--    against published PPDA tables, and 7.91 would not survive that. The
--    same flaw is in the World Cup version (0040) that 0141 copied; this
--    fixes the club function only, and the nations one is left for a pass
--    over the WC pages.

-- ── 1. The PPDA fix ──────────────────────────────────────────────────────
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
      -- Fouls COMMITTED only. See the note above: without the outcome filter
      -- a club is credited with the fouls it suffered in the opponent's half.
      count(*) filter (
        where e.x >= 40
          and (
            e.event_type in ('Tackle', 'Interception', 'Challenge')
            or (e.event_type = 'Foul' and e.outcome = 'Unsuccessful')
          )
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
      round(sum(opp.build_passes)::numeric / nullif(sum(own.press_actions), 0), 2) as ppda
    from sides sd
    join per_mt own on own.match_id_ws = sd.ws_id and own.tid = sd.tid
    join per_mt opp on opp.match_id_ws = sd.ws_id and opp.tid = sd.opp
    group by sd.tid
  ),
  board as (
    select
      p.tid, p.ppda, p.matches,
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

-- ── 2. The foul board ────────────────────────────────────────────────────
-- Fouls COMMITTED per match, and how far up the pitch they happen. Counts
-- only the offender's row, so the totals are real fouls rather than double,
-- and avg_x stays in one frame instead of averaging a club's own fouls with
-- the mirrored positions of fouls committed against it.
create or replace function public.get_league_foul_board(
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

  with played as (
    select te.lens_team_id as tid, count(distinct e.match_id_ws)::int as matches
    from raw_whoscored_events_players e
    join team_external_ids te
      on te.provider = 'whoscored' and te.provider_name = e.team_name_ws
    where e.competition_code = v_cc and e.season_start_year = v_yr
    group by 1
  ),
  committed as (
    select te.lens_team_id as tid,
      count(*)::int as fouls,
      avg(e.x) as avg_x
    from raw_whoscored_events_players e
    join team_external_ids te
      on te.provider = 'whoscored' and te.provider_name = e.team_name_ws
    where e.competition_code = v_cc
      and e.season_start_year = v_yr
      and e.event_type = 'Foul'
      and e.outcome = 'Unsuccessful'
      and e.x is not null
    group by 1
  ),
  board as (
    select
      c.tid, c.fouls, p.matches,
      round(c.fouls::numeric / nullif(p.matches, 0), 2) as fouls_per_match,
      -- Metres from own goal on a standard 105 m pitch, the same convention
      -- the pressing card uses.
      round((c.avg_x * 1.05)::numeric, 1) as foul_height,
      rank() over (order by c.fouls::numeric / nullif(p.matches, 0) desc) as fouls_rank,
      rank() over (order by c.avg_x desc) as height_rank
    from committed c
    join played p on p.tid = c.tid
    where p.matches > 0
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'lens_team_id',    t.lens_team_id,
    'name',            t.name,
    'normalized_name', t.normalized_name,
    'badge_url',       t.badge_url,
    'colour_primary',  t.colour_primary,
    'is_focus',        (b.tid = p_lens_team_id),
    'fouls',           b.fouls,
    'matches',         b.matches,
    'fouls_per_match', b.fouls_per_match,
    'foul_height',     b.foul_height,
    'fouls_rank',      b.fouls_rank,
    'height_rank',     b.height_rank
  ) order by b.fouls_per_match desc), '[]'::jsonb)
  into v_result
  from board b
  join teams t on t.lens_team_id = b.tid;

  return v_result;
end;
$function$;

grant execute on function public.get_league_foul_board(uuid, text, integer)
  to anon, authenticated, service_role;
