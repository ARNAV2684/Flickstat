-- 0170: canonical matches follow WhoScored when a fixture is rescheduled.
--
-- A fixture's canonical row is created when the season schedule is first
-- published, with the placeholder date and time every league uses until the
-- TV picks are announced (Saturday afternoon for most of a round). WhoScored
-- then moves the fixture to its real date and kickoff, but the match resolver
-- only ever filled match_date and kickoff_utc while they were NULL, so the
-- canonical row kept the placeholder for good.
--
-- Found when Real Sociedad 0-4 Real Madrid and Barcelona 2-1 Atletico, both
-- played on 2026-12-02 (a round brought forward), still sat on 2027-02-07,
-- the date of their original round. The audit behind this migration found it
-- everywhere: 151 played matches on the wrong date or kickoff (105 La Liga,
-- 39 Premier League 2026/27, 7 from the end of 2025/26), mostly a day or two
-- out, three by more than a month, plus 105 upcoming fixtures. For every
-- played one BSD's kickoff agrees with WhoScored's to the minute.
--
-- The date is not cosmetic: it is in the match page URL, it orders the
-- fixture lists and form strips, and it decides which matchweek a result
-- sits in.
--
-- 1. sync_match_dates_from_whoscored() moves match_date and kickoff_utc to
--    WhoScored's values whenever they differ, provided BSD agrees (same
--    kickoff, or the same UTC date) or has nothing to say. BSD only has
--    something to say once it has the match started or finished: before
--    kickoff it carries one placeholder time for a whole round, so it was
--    "disagreeing" with WhoScored's real TV slots on all 19 upcoming fixtures
--    it was checked against. A disagreement on a match BSD has seen played is
--    held, not guessed at (none today). Returns every candidate with whether
--    it moved, so the resolver can log them. The match resolver (daily step
--    7) calls it after linking.
--
-- 2. get_match_by_slug falls back to the same fixture near the slug's date.
--    The date is in the URL, so every correction changes a match's address;
--    links already shared or indexed would otherwise 404. When the exact date
--    misses, it takes the same home and away team within 120 days of the slug
--    date (a home/away pairing happens once a league season, so this cannot
--    pick the wrong fixture), nearest first. The page then redirects the old
--    address to the new one.

-- ─── 1. Date sync ─────────────────────────────────────────────────────────
create or replace function public.sync_match_dates_from_whoscored(p_dry_run boolean default false)
returns table(lens_match_id uuid, home_team text, away_team text,
              old_date date, new_date date, old_kickoff timestamptz, new_kickoff timestamptz,
              applied boolean)
language plpgsql
security definer
set search_path to 'public'
as $function$
#variable_conflict use_column
begin
  return query
  with cand as (
    select m.lens_match_id, m.home_team, m.away_team,
           m.match_date as old_date, w.match_date as new_date,
           m.kickoff_utc as old_kickoff, coalesce(w.kickoff_utc, m.kickoff_utc) as new_kickoff,
           -- BSD's kickoff only once BSD has the match under way or over.
           -- Before that BSD carries a round-wide placeholder (every La Liga
           -- game of a round at 19:00 Sunday, every Premier League game at
           -- 15:00 Saturday) while WhoScored already has the TV slots.
           (select (b.raw_payload->>'event_date')::timestamptz
              from match_external_ids xb
              join raw_bsd_league_matches b on b.bsd_event_id::text = xb.external_id
             where xb.lens_match_id = m.lens_match_id and xb.provider = 'bsd'
               and coalesce(b.status, b.raw_payload->>'status', 'notstarted')
                   not in ('notstarted', 'postponed', 'canceled')
             limit 1) as bsd_kickoff
    from matches m
    join match_external_ids x on x.lens_match_id = m.lens_match_id and x.provider = 'whoscored'
    join raw_whoscored_matches w on w.whoscored_match_id::text = x.external_id
    where w.match_date is not null
      and (m.match_date is distinct from w.match_date
           or (w.kickoff_utc is not null and m.kickoff_utc is distinct from w.kickoff_utc))
  )
  , judged as (
    select c.*,
           (c.bsd_kickoff is null
            or c.bsd_kickoff = c.new_kickoff
            or (c.bsd_kickoff at time zone 'UTC')::date = c.new_date) as agreed
    from cand c
  ),
  moved as (
    update matches m
       set match_date = j.new_date,
           kickoff_utc = j.new_kickoff,
           updated_at = now()
      from judged j
     where m.lens_match_id = j.lens_match_id
       and j.agreed
       and not p_dry_run
    returning m.lens_match_id
  )
  select j.lens_match_id, j.home_team, j.away_team, j.old_date, j.new_date,
         j.old_kickoff, j.new_kickoff,
         exists (select 1 from moved mv where mv.lens_match_id = j.lens_match_id)
  from judged j
  order by j.new_date;
end;
$function$;

revoke all on function public.sync_match_dates_from_whoscored(boolean) from public, anon, authenticated;

-- ─── 2. Old match URLs still find their match ──────────────────────────────
create or replace function public.get_match_by_slug(p_slug text)
 returns jsonb
 language plpgsql
 stable security definer
as $function$
DECLARE
  v_date TEXT;
  v_remainder TEXT;
  v_home_slug TEXT;
  v_away_slug TEXT;
  v_match RECORD;
  v_ws_id TEXT;
  v_us_id TEXT;
  v_home_team RECORD;
  v_away_team RECORD;
  v_lineups JSONB;
  v_result JSONB;
  v_home_ws TEXT;
BEGIN
  v_date := RIGHT(p_slug, 10);
  v_remainder := LEFT(p_slug, LENGTH(p_slug) - 11);
  v_home_slug := SPLIT_PART(v_remainder, '-vs-', 1);
  v_away_slug := SPLIT_PART(v_remainder, '-vs-', 2);

  IF v_home_slug = '' OR v_away_slug = '' OR v_date !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_match
  FROM matches m
  WHERE m.match_date = v_date::DATE
    AND LOWER(REPLACE(m.home_team, ' ', '-')) = v_home_slug
    AND LOWER(REPLACE(m.away_team, ' ', '-')) = v_away_slug;

  -- The fixture was rescheduled after this URL was made (see 0170 header):
  -- same pairing, nearest date within 120 days. The page redirects.
  IF NOT FOUND THEN
    SELECT * INTO v_match
    FROM matches m
    WHERE m.match_date BETWEEN v_date::DATE - 120 AND v_date::DATE + 120
      AND LOWER(REPLACE(m.home_team, ' ', '-')) = v_home_slug
      AND LOWER(REPLACE(m.away_team, ' ', '-')) = v_away_slug
    ORDER BY abs(m.match_date - v_date::DATE)
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT me.external_id INTO v_ws_id
  FROM match_external_ids me
  WHERE me.lens_match_id = v_match.lens_match_id AND me.provider = 'whoscored';

  SELECT me.external_id INTO v_us_id
  FROM match_external_ids me
  WHERE me.lens_match_id = v_match.lens_match_id AND me.provider = 'understat';

  SELECT t.badge_url, t.colour_primary, t.colour_secondary, t.normalized_name, t.name AS canonical_name
  INTO v_home_team
  FROM teams t
  JOIN team_external_ids te ON te.lens_team_id = t.lens_team_id
  WHERE te.provider_name = v_match.home_team
     OR t.name = v_match.home_team
  LIMIT 1;

  SELECT t.badge_url, t.colour_primary, t.colour_secondary, t.normalized_name, t.name AS canonical_name
  INTO v_away_team
  FROM teams t
  JOIN team_external_ids te ON te.lens_team_id = t.lens_team_id
  WHERE te.provider_name = v_match.away_team
     OR t.name = v_match.away_team
  LIMIT 1;

  IF v_ws_id IS NOT NULL THEN
    SELECT e.team_name_ws INTO v_home_ws
    FROM (SELECT DISTINCT team_name_ws FROM raw_whoscored_lineups WHERE match_id_ws = v_ws_id) e
    JOIN team_external_ids te ON te.provider = 'whoscored' AND te.provider_name = e.team_name_ws
    JOIN teams t ON t.lens_team_id = te.lens_team_id
    WHERE EXISTS (
      SELECT 1 FROM team_external_ids te2
      WHERE te2.lens_team_id = t.lens_team_id
        AND (te2.provider_name = v_match.home_team OR t.name = v_match.home_team)
    )
    LIMIT 1;

    IF v_home_ws IS NULL THEN
      SELECT e.team_name_ws INTO v_home_ws
      FROM (SELECT DISTINCT team_name_ws FROM raw_whoscored_lineups WHERE match_id_ws = v_ws_id) e
      WHERE e.team_name_ws = v_match.home_team
      LIMIT 1;
    END IF;

    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'player_name', l.player_name_ws,
        'player_id_ws', l.player_id_ws,
        'position_ws', l.position_ws,
        'shirt_number', l.shirt_number_ws,
        'is_starter', l.is_starter,
        'team', CASE
          WHEN l.team_name_ws = v_home_ws THEN v_match.home_team
          ELSE v_match.away_team
        END,
        'formation', l.formation_ws
      ) ORDER BY l.team_name_ws, l.is_starter DESC, l.position_ws
    ), NULL) INTO v_lineups
    FROM raw_whoscored_lineups l
    WHERE l.match_id_ws = v_ws_id;
  END IF;

  v_result := jsonb_build_object(
    'lens_match_id', v_match.lens_match_id,
    'match_date', v_match.match_date,
    'home_team', v_match.home_team,
    'away_team', v_match.away_team,
    'home_score', v_match.home_score,
    'away_score', v_match.away_score,
    'competition', v_match.competition,
    'season', v_match.season,
    'home_badge_url', v_home_team.badge_url,
    'away_badge_url', v_away_team.badge_url,
    'home_colour', v_home_team.colour_primary,
    'away_colour', v_away_team.colour_primary,
    'home_colour_secondary', v_home_team.colour_secondary,
    'away_colour_secondary', v_away_team.colour_secondary,
    'home_team_slug', REPLACE(v_home_team.normalized_name, ' ', '-'),
    'away_team_slug', REPLACE(v_away_team.normalized_name, ' ', '-'),
    'ws_match_id', v_ws_id,
    'us_match_id', v_us_id,
    'lineups', v_lineups
  );

  RETURN v_result;
END;
$function$;

-- ─── 3. Repair the backlog ─────────────────────────────────────────────────
select count(*) filter (where applied) as moved, count(*) filter (where not applied) as held
from public.sync_match_dates_from_whoscored();
