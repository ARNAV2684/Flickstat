-- 0156: club_shots — one read surface for shots from Understat and BSD.
--
-- Plan: docs/BSD_SHOTS_FALLBACK_PLAN.md, sections 3 (D1, D4) and 5.2.
--
-- Today 19 functions and 4 frontend queries read raw_understat_shots_players
-- and reach canonical ids through the Understat bridges, so a match with no
-- Understat id has no shots anywhere on the site. This view returns shots from
-- both providers in the Understat column shape, keyed on canonical ids
-- (lens_match_id, lens_player_id). 0157 points the readers at it; after that,
-- adding or removing a provider never touches a reader again.
--
-- Applying this changes nothing a user sees: no reader uses the view yet, and
-- until resolver_bsd writes match_external_ids(provider='bsd') rows the BSD
-- branch is empty.
--
--
-- UNDERSTAT WINS, PER MATCH. The BSD branch returns a match's shots only when
-- that match has no Understat shots. So when Understat recovers and backfills,
-- the match switches back on its own, with no clean-up job (D4).
--
-- CONVERSION HAPPENS HERE AND NOWHERE ELSE. raw_bsd_league_shots holds BSD's
-- own vocabulary and coordinates (0155). Unknown BSD values pass through
-- unchanged, so a new label appears as itself instead of silently becoming a
-- miss.
--
--   coordinates  Understat: 0-1, attacked goal at x = 1.
--                BSD: 0-100, distance from the attacked goal.
--                x = 1 - pos_x/100  (a penalty: Understat 0.885, BSD ~11.5)
--
-- >>> THREE RULES BELOW DEPEND ON PHASE 0 (scripts/bsd_phase0_checks.py). <<<
-- Each is marked "PHASE 0". The values written are the World Cup page's
-- (frontend/lib/queries/wc/match-analysis.ts), which drew correct maps all
-- tournament, but that page never had to agree with Understat. Confirm them
-- against the report's `answers` block before applying:
--   y         answers.y_rule              (check 0.4)
--   side      answers.own_goal_side_bsd   (check 0.5, own goals only; the
--                                          Understat half is settled, below)
--   minute    answers.minute_rule         (stoppage time)
--
--
-- ACCESS. security_invoker, and no grants to anon or authenticated. The view
-- sits over service-role-only tables, and a default (owner-rights) view would
-- hand their rows to whoever can select from it. Readers are SECURITY DEFINER
-- functions owned by postgres (0157 makes sure of that, as 0143 did for the
-- raw readers), which read through it as owner.


-- ─── Index the Understat-wins check ─────────────────────────────────────────
-- The BSD branch asks "does this match have any Understat shot" per row. The
-- only documented index on raw_understat_shots_players is on player_id_us.
-- Guarded, because the table predates the migrations folder and an index on
-- match_id_us may already exist under another name.
do $$
begin
  if not exists (
    select 1
    from pg_index i
    join pg_attribute a
      on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
    where i.indrelid = 'public.raw_understat_shots_players'::regclass
      and a.attname = 'match_id_us'
  ) then
    create index raw_understat_shots_players_match_idx
      on public.raw_understat_shots_players (match_id_us);
  end if;
end
$$;


-- ─── The view ───────────────────────────────────────────────────────────────
create or replace view public.club_shots
with (security_invoker = true)
as
-- Understat, unchanged apart from the canonical ids.
select
  us.understat_shot_id                 as shot_id,
  'understat'::text                    as source,
  um.lens_match_id,
  up.lens_player_id,                   -- null when the shooter is unmatched
  us.player_id_us                      as provider_player_id,
  up.provider_player_name,
  ua.lens_player_id                    as assist_lens_player_id,
  us.minute,
  us.x,
  us.y,
  us.xg,
  us.result,
  us.situation,
  us.shot_type,
  us.last_action,
  us.side,
  (us.result = 'OwnGoal')              as is_own_goal,
  -- Legacy ids, so 0157 can move readers over one at a time.
  us.match_id_us,
  us.player_id_us,
  us.assisted_by_id_us
from public.raw_understat_shots_players us
join public.match_external_ids um
  on um.provider = 'understat' and um.external_id = us.match_id_us
left join public.player_external_ids up
  on up.provider = 'understat' and up.external_id = us.player_id_us
left join public.player_external_ids ua
  on ua.provider = 'understat' and ua.external_id = us.assisted_by_id_us

union all

-- BSD, converted to Understat's shape, only for matches Understat lacks.
select
  'bsd_' || s.bsd_shot_id              as shot_id,
  'bsd'::text                          as source,
  bm.lens_match_id,
  bp.lens_player_id,
  s.bsd_api_id::text                   as provider_player_id,
  coalesce(bp.provider_player_name, rp.name) as provider_player_name,
  null::uuid                           as assist_lens_player_id,  -- BSD shot maps carry no assister
  s.minute,                            -- PHASE 0: or s.minute + coalesce(s.added_time, 0)
  (1 - s.pos_x / 100)::float8          as x,
  (s.pos_y / 100)::float8              as y,      -- PHASE 0: or (1 - s.pos_y / 100)
  s.xg::float8                         as xg,
  case
    when s.shot_type = 'goal' and s.goal_type = 'own' then 'OwnGoal'
    when s.shot_type = 'goal'  then 'Goal'
    when s.shot_type = 'save'  then 'SavedShot'
    when s.shot_type = 'miss'  then 'MissedShots'
    when s.shot_type = 'block' then 'BlockedShot'
    when s.shot_type = 'post'  then 'ShotOnPost'
    else s.shot_type
  end                                  as result,
  case
    when s.situation in ('assisted', 'regular', 'fast-break')       then 'OpenPlay'
    when s.situation = 'corner'                                     then 'FromCorner'
    when s.situation in ('set-piece', 'throw-in-set-piece')         then 'SetPiece'
    when s.situation = 'free-kick'                                  then 'DirectFreekick'
    when s.situation = 'penalty'                                    then 'Penalty'
    else s.situation
  end                                  as situation,
  case
    when s.body_part = 'right-foot' then 'RightFoot'
    when s.body_part = 'left-foot'  then 'LeftFoot'
    when s.body_part = 'head'       then 'Head'
    when s.body_part = 'other'      then 'OtherBodyPart'
    else s.body_part
  end                                  as shot_type,
  null::text                           as last_action,  -- BSD has no equivalent
  -- Understat puts an own goal on the side of the player who scored it, i.e.
  -- the team that CONCEDED (live DB, 18 Nov 2026: 56 of 57 own-goal matches
  -- reproduce the score that way), and get_match_key_events and
  -- get_team_fixture_details rely on that. PHASE 0: if check 0.5 finds BSD's
  -- is_home names the team that BENEFITED, flip it for goal_type = 'own'.
  case when s.is_home then 'h' else 'a' end as side,
  (s.goal_type = 'own')                as is_own_goal,
  null::text                           as match_id_us,
  null::text                           as player_id_us,
  null::text                           as assisted_by_id_us
from public.raw_bsd_league_shots s
join public.match_external_ids bm
  on bm.provider = 'bsd' and bm.external_id = s.bsd_event_id::text
left join public.player_external_ids bp
  on bp.provider = 'bsd' and bp.external_id = s.bsd_api_id::text
left join public.raw_bsd_league_players rp
  on rp.bsd_api_id = s.bsd_api_id
where s.situation is distinct from 'shootout'   -- spot-kicks belong on the result line
  and not exists (
    select 1
    from public.match_external_ids um
    join public.raw_understat_shots_players us
      on us.match_id_us = um.external_id
    where um.provider = 'understat'
      and um.lens_match_id = bm.lens_match_id
  );

revoke all on public.club_shots from anon, authenticated;

comment on view public.club_shots is
  'Shots from Understat and BSD in Understat''s column shape, keyed on lens ids. BSD rows appear only for matches with no Understat shots. Read through SECURITY DEFINER functions only. See docs/BSD_SHOTS_FALLBACK_PLAN.md.';
comment on column public.club_shots.source is
  '''understat'' or ''bsd''. The two use different xG models; the shot map labels BSD matches.';
comment on column public.club_shots.match_id_us is
  'Legacy Understat id, null for BSD rows. Exists so readers can move to lens_match_id one at a time.';
comment on column public.club_shots.assisted_by_id_us is
  'Legacy raw Understat assister id, null for BSD rows. get_player_shots(uuid) still returns it; use assist_lens_player_id otherwise.';


-- ─── The date a match was actually played ───────────────────────────────────
-- matches.match_date is stale for rescheduled fixtures: on 18 Nov 2026 it
-- disagreed with WhoScored on 118 matches (55 played this season), by up to
-- 35 days (Levante v Athletic: 16 Sep stored, played 21 Oct). WhoScored's date
-- agreed with Understat's on all 558 matches both cover. Shot readers that
-- need a date used Understat's, which a BSD match does not have, so they take
-- it from here instead: WhoScored's, else the canonical one. For every
-- Understat match that is exactly the date they used before.
create or replace view public.club_match_dates
with (security_invoker = true)
as
select distinct on (m.lens_match_id)
  m.lens_match_id,
  coalesce(wm.match_date, m.match_date) as match_date
from public.matches m
left join public.match_external_ids mw
  on mw.lens_match_id = m.lens_match_id and mw.provider = 'whoscored'
left join public.raw_whoscored_matches wm
  on wm.whoscored_match_id::text = mw.external_id
order by m.lens_match_id, wm.match_date nulls last;

revoke all on public.club_match_dates from anon, authenticated;

comment on view public.club_match_dates is
  'Play date per canonical match: WhoScored''s, else matches.match_date (stale for rescheduled fixtures). Read through SECURITY DEFINER functions only.';


-- ─── Which finished matches still have no shots ─────────────────────────────
-- Used by the pipeline's fallback step (plan 8.1): a finished canonical match
-- in this competition and season, on or after p_since, with no row in
-- club_shots from either provider. us_match_id is returned so the pipeline can
-- tell "Understat's page failed for this match" from "Understat never listed
-- it". Called with the service role only.
create or replace function public.get_matches_missing_shots(
  p_competition_code  text,
  p_season_start_year integer,
  p_since             date default null
)
returns table (
  lens_match_id uuid,
  match_date    date,
  home_team     text,
  away_team     text,
  home_score    integer,
  away_score    integer,
  ws_match_id   text,
  us_match_id   text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.lens_match_id, d.match_date, m.home_team, m.away_team,
         m.home_score, m.away_score, ws.external_id, us.external_id
  from public.matches m
  join public.club_match_dates d on d.lens_match_id = m.lens_match_id
  join public.competitions c
    on c.code = p_competition_code
   -- competition_id is the target key (0045); the text column is still
   -- authoritative for rows the resolver has not stamped yet.
   and (m.competition_id = c.competition_id
        or (m.competition_id is null and m.competition = c.name))
  left join public.match_external_ids ws
    on ws.lens_match_id = m.lens_match_id and ws.provider = 'whoscored'
  left join public.match_external_ids us
    on us.lens_match_id = m.lens_match_id and us.provider = 'understat'
  where m.season = p_season_start_year::text
    and m.home_score is not null
    and (p_since is null or d.match_date >= p_since)
    and not exists (
      select 1 from public.club_shots s where s.lens_match_id = m.lens_match_id
    )
  order by d.match_date, m.lens_match_id
$$;

revoke all on function public.get_matches_missing_shots(text, integer, date)
  from public, anon, authenticated;
grant execute on function public.get_matches_missing_shots(text, integer, date)
  to service_role;

comment on function public.get_matches_missing_shots(text, integer, date) is
  'Finished matches in a competition-season with no shots from any provider. Drives the BSD fallback step in run_pipeline.py.';
