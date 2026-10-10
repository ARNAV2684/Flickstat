-- 0136: the title race, and a position bug the old chart has been drawing.
--
-- ─────────────────────────────────────────────────────────────────────────
-- 1. THE BUG
--
-- get_team_position_history computed league position as
--
--   1 + (number of OTHER teams strictly ahead, taking each one's latest
--        cumulative row with match_date <= this match's date)
--
-- A club that had not kicked off yet has no such row, so it was not counted.
-- On the opening weekend that is most of the division: Bournemouth lost 2-4
-- on the Friday night of 2025/26 and the chart put them SECOND, because the
-- other eighteen clubs did not exist yet. Six clubs were wrong that way in
-- EPL 2025/26, all of them at game 1, all of them losers of their opener.
--
-- The fix is to carry every club forward on nil points rather than drop it,
-- which is how a league table actually works, and then rank. Checked against
-- the old function across the whole of EPL 2025/26: 754 of 760 rows identical,
-- the 6 differences all the game-1 case above.
--
-- ─────────────────────────────────────────────────────────────────────────
-- 2. THE COST
--
-- That correlated subquery also ran once per row over the whole season's
-- cumulative set, which is quadratic: 230 ms for a division across a full
-- season. Replaced with a carry-forward and a single rank() window, it is
-- 14 ms for the same work. The league-wide function below is therefore no
-- more expensive than the single-team one was.
--
-- ─────────────────────────────────────────────────────────────────────────
-- 3. WHY A LEAGUE-WIDE FUNCTION AT ALL
--
-- The redesigned Season Trajectory card draws a title race: this club's
-- position line against its nearest rivals, plus the top four as they stood
-- after any chosen game. None of that is answerable from one club's history.
-- The machinery already existed inside get_team_position_history, which built
-- the whole division and then threw it away on the last line; this exposes it
-- instead of recomputing it per club.
--
-- GAME NUMBER, NOT GAMEWEEK. Both functions count each club's own matches in
-- date order. With a postponement that is NOT the competition matchday, and
-- two clubs' "gameweek 7" can be different dates. The position, though, is
-- always as of the real date, so it stays correct; only the label would lie,
-- which is why the card says "after 7 games" and never "GW7".

-- ── Shared ranking, used by both functions ───────────────────────────────
-- Kept as one function so the two can never disagree about what 4th place
-- means. Returns one row per club per match: their cumulative record and the
-- position it put them in on that date.
-- Column list changes, so the old signature goes first.
drop function if exists public.league_table_progress(text, integer);

create or replace function public.league_table_progress(
  p_competition_code text,
  p_season_start_year integer
)
returns table(
  team_id uuid,
  match_date date,
  -- Null on a matchday this club did not play. Every club appears on every
  -- matchday, because that is what a league table is: the snapshot has to
  -- include the clubs sitting at home, or the positions are wrong.
  lens_match_id uuid,
  game_no integer,
  is_home boolean,
  opponent_raw text,
  home_team text,
  away_team text,
  gf integer,
  ga integer,
  cum_points integer,
  cum_gd integer,
  cum_gf integer,
  "position" integer
)
language sql
stable security definer
set search_path to 'public'
as $function$
  with scoped_season as (
    select s.season_id, s.competition_id
    from seasons s
    join competitions c on c.competition_id = s.competition_id
    where c.code = p_competition_code and s.start_year = p_season_start_year
  ),
  team_aliases as (
    select distinct t.lens_team_id, v.variant
    from teams t
    cross join lateral (
      select unnest(
        array[t.name] || coalesce(
          (select array_agg(distinct te.provider_name)
             from team_external_ids te
            where te.lens_team_id = t.lens_team_id
              and te.provider_name is not null),
          array[]::text[])
      ) as variant
    ) v
  ),
  per_team_match as (
    select m.match_date, m.lens_match_id, ht.lens_team_id as team_id,
           true as is_home, m.away_team as opponent_raw,
           m.home_team, m.away_team,
           m.home_score as gf, m.away_score as ga,
           case when m.home_score > m.away_score then 3
                when m.home_score = m.away_score then 1 else 0 end as pts
    from matches m
    join scoped_season ss on ss.season_id = m.season_id
                         and ss.competition_id = m.competition_id
    join team_aliases ht on ht.variant = m.home_team
    join team_aliases at on at.variant = m.away_team
    where m.home_score is not null and m.away_score is not null
    union all
    select m.match_date, m.lens_match_id, at.lens_team_id,
           false, m.home_team,
           m.home_team, m.away_team,
           m.away_score, m.home_score,
           case when m.away_score > m.home_score then 3
                when m.away_score = m.home_score then 1 else 0 end
    from matches m
    join scoped_season ss on ss.season_id = m.season_id
                         and ss.competition_id = m.competition_id
    join team_aliases ht on ht.variant = m.home_team
    join team_aliases at on at.variant = m.away_team
    where m.home_score is not null and m.away_score is not null
  ),
  cum as (
    select ptm.team_id, ptm.match_date, ptm.lens_match_id,
           ptm.is_home, ptm.opponent_raw, ptm.home_team, ptm.away_team,
           ptm.gf, ptm.ga,
           row_number() over w as game_no,
           sum(ptm.pts) over w as cum_points,
           sum(ptm.gf)  over w as cum_gf,
           sum(ptm.ga)  over w as cum_ga
    from per_team_match ptm
    window w as (
      partition by ptm.team_id
      order by ptm.match_date, ptm.lens_match_id
      rows unbounded preceding
    )
  ),
  -- Every club against every matchday, whether they played that day or not.
  grid as (
    select t.team_id, d.match_date,
           c.lens_match_id, c.game_no, c.is_home, c.opponent_raw,
           c.home_team, c.away_team, c.gf, c.ga,
           c.cum_points, c.cum_gf - c.cum_ga as cum_gd, c.cum_gf
    from (select distinct cum.team_id from cum) t
    cross join (select distinct cum.match_date from cum) d
    left join cum c on c.team_id = t.team_id and c.match_date = d.match_date
  ),
  -- Carry the last known record forward over the days a club did not play.
  -- `grp` increments on each non-null row, so first_value within the group
  -- is that club's standing record. This is the half the old function was
  -- missing: a club with no rows yet carries nil points rather than vanishing.
  carried as (
    select x.team_id, x.match_date,
           x.lens_match_id, x.game_no, x.is_home, x.opponent_raw,
           x.home_team, x.away_team, x.gf as m_gf, x.ga as m_ga,
           coalesce(first_value(x.cum_points) over w2, 0) as pts,
           coalesce(first_value(x.cum_gd)     over w2, 0) as gd,
           coalesce(first_value(x.cum_gf)     over w2, 0) as gf
    from (
      select g.*, count(g.cum_points) over (partition by g.team_id order by g.match_date) as grp
      from grid g
    ) x
    window w2 as (partition by x.team_id, x.grp order by x.match_date)
  ),
  -- rank(), not row_number(): clubs level on points, goal difference and
  -- goals scored share a position, which is what the old "count strictly
  -- ahead" arithmetic also produced.
  ranked as (
    select c.*,
           rank() over (partition by c.match_date
                        order by c.pts desc, c.gd desc, c.gf desc) as position
    from carried c
  )
  select r.team_id, r.match_date, r.lens_match_id, r.game_no::int,
         r.is_home, r.opponent_raw, r.home_team, r.away_team,
         r.m_gf::int, r.m_ga::int,
         r.pts::int, r.gd::int, r.gf::int, r.position::int
  from ranked r;
$function$;

grant execute on function public.league_table_progress(text, integer)
  to anon, authenticated, service_role;

-- ── 1. The existing single-club history, now on the shared ranking ───────
-- Same signature and same columns, so nothing downstream changes except the
-- game-1 positions, which stop being wrong.
create or replace function public.get_team_position_history(
  p_lens_team_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(
  gameweek        integer,
  match_date      date,
  lens_match_id   uuid,
  match_slug      text,
  opponent        text,
  opponent_slug   text,
  opponent_badge  text,
  is_home         boolean,
  goals_for       integer,
  goals_against   integer,
  result          text,
  points          integer,
  won             integer,
  drawn           integer,
  lost            integer,
  gd              integer,
  "position"      integer
)
language sql
stable security definer
set search_path to 'public'
as $function$
  with scope as (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral team_default_scope(p_lens_team_id) d on true
  ),
  prog as (
    select p.*
    from scope, lateral league_table_progress(scope.cc, scope.yr) p
    where p.team_id = p_lens_team_id
      and p.lens_match_id is not null
  ),
  detail as (
    select p.* from prog p
  )
  select
    d.game_no as gameweek,
    d.match_date,
    d.lens_match_id,
    lower(regexp_replace(d.home_team, '\s+', '-', 'g')) || '-vs-' ||
      lower(regexp_replace(d.away_team, '\s+', '-', 'g')) || '-' ||
      d.match_date::text as match_slug,
    opp.name as opponent,
    replace(opp.normalized_name, ' ', '-') as opponent_slug,
    opp.badge_url as opponent_badge,
    d.is_home,
    d.gf as goals_for,
    d.ga as goals_against,
    case when d.gf > d.ga then 'W'
         when d.gf = d.ga then 'D' else 'L' end as result,
    d.cum_points as points,
    (count(*) filter (where d.gf > d.ga) over w)::int as won,
    (count(*) filter (where d.gf = d.ga) over w)::int as drawn,
    (count(*) filter (where d.gf < d.ga) over w)::int as lost,
    d.cum_gd as gd,
    d."position"
  from detail d
  -- The opponent's raw string is a provider name OR the canonical name;
  -- matching only on team_external_ids would miss the clubs stored under
  -- their own name, which is the gap team_aliases exists to close.
  join lateral (
    select t.name, t.normalized_name, t.badge_url
    from teams t
    where t.name = d.opponent_raw
       or exists (select 1 from team_external_ids te2
                   where te2.lens_team_id = t.lens_team_id
                     and te2.provider_name = d.opponent_raw)
    limit 1
  ) opp on true
  window w as (order by d.game_no rows unbounded preceding)
  order by d.game_no;
$function$;

grant execute on function public.get_team_position_history(uuid, text, integer)
  to anon, authenticated;

-- ── 2. The race: this club plus its nearest rivals ───────────────────────
-- One jsonb document, cached with the page.
--
-- TWO SHAPES, FOR TWO DIFFERENT JOBS.
--
-- `teams` is the handful of clubs the chart draws lines for: the focus club
-- plus the current top of the table, p_limit in all.
--
-- `snapshots` is the top four as it ACTUALLY STOOD after each of the focus
-- club's games, computed over the whole division rather than over those few
-- clubs. That matters: a club lying ninth today may well have been third in
-- September, and a top four drawn from six clubs would quietly omit it. It
-- is also why this is not simply `p_limit := 20` -- a whole division's
-- series runs to 64 KB of JSON at the end of a season, where the snapshots
-- are a few hundred bytes and exactly right.
create or replace function public.get_league_position_history(
  p_lens_team_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null,
  p_limit integer default 6
)
returns jsonb
language sql stable security definer set search_path to 'public'
as $function$
  with scope as (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral team_default_scope(p_lens_team_id) d on true
  ),
  prog as (
    select p.* from scope, lateral league_table_progress(scope.cc, scope.yr) p
  ),
  latest as (
    select distinct on (prog.team_id)
      prog.team_id, prog.cum_points, prog.cum_gd, prog.game_no, prog."position"
    from prog
    where prog.lens_match_id is not null
    order by prog.team_id, prog.match_date desc
  ),
  picked as (
    select l.*, (l.team_id = p_lens_team_id) as is_focus
    from latest l
    order by (l.team_id = p_lens_team_id) desc, l."position"
    limit greatest(p_limit, 1)
  ),
  -- The focus club's own games, which the card's cards and the snapshots
  -- are both keyed on.
  focus_games as (
    select p.game_no, p.match_date
    from prog p
    where p.team_id = p_lens_team_id and p.lens_match_id is not null
  )
  select jsonb_build_object(
    'teams', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'lens_team_id',    t.lens_team_id,
          'name',            t.name,
          'normalized_name', t.normalized_name,
          'badge_url',       t.badge_url,
          'colour_primary',  t.colour_primary,
          'is_focus',        pk.is_focus,
          'position',        pk."position",
          'points',          pk.cum_points,
          'games',           pk.game_no,
          'series',          (
            -- game_no only: the chart's x axis is the club's own match
            -- count, and a date per point would be ~6 KB of payload nobody
            -- reads. The cards carry the dates.
            select jsonb_agg(jsonb_build_object(
                     'game_no',  p2.game_no,
                     'points',   p2.cum_points,
                     'position', p2."position")
                   order by p2.game_no)
            from prog p2
            where p2.team_id = pk.team_id and p2.lens_match_id is not null
          )
        )
        order by pk.is_focus desc, pk."position"
      )
      from picked pk join teams t on t.lens_team_id = pk.team_id
    ), '[]'::jsonb),
    'snapshots', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'game_no', fg.game_no,
          'top', (
            -- No crest here: the mini table is position, name and points,
            -- and badge URLs are ~120 bytes each across every game.
            select jsonb_agg(jsonb_build_object(
                     'name',            t2.name,
                     'normalized_name', t2.normalized_name,
                     'is_focus',        (p3.team_id = p_lens_team_id),
                     'position',        p3."position",
                     'points',          p3.cum_points)
                   order by p3."position")
            from prog p3
            join teams t2 on t2.lens_team_id = p3.team_id
            where p3.match_date = fg.match_date and p3."position" <= 4
          )
        )
        order by fg.game_no
      )
      from focus_games fg
    ), '[]'::jsonb)
  );
$function$;

grant execute on function public.get_league_position_history(uuid, text, integer, integer)
  to anon, authenticated, service_role;
