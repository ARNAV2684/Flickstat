-- Grade players against their own role, not a four-bucket approximation of it.
--
-- THE PROBLEM
--
-- mv_player_radar pools percentiles into four buckets — Goalkeeper, Defender,
-- Midfielder, Forward. "Forward" holds both wingers and centre-forwards, and
-- those are different jobs. Grading them against one another produces a
-- verdict nobody would defend:
--
--   Erling Haaland   2979 min   finishing 100   progression 6    overall 56
--   Jérémy Doku      1783 min   finishing 44    progression 99   overall 71
--
-- Haaland's 6th-percentile progression is not a weakness. A number 9 is not
-- supposed to carry the ball from deep, and a winger is not supposed to lead
-- the line. The bucket, not the player, was wrong. The same collapse hides
-- inside the other three: centre-backs pooled with full-backs, holding
-- midfielders with playmakers.
--
-- THE APPROACH
--
-- A new materialised view that re-ranks the SAME per-90 rates within a finer
-- role. mv_player_radar already stores every rate column, so nothing is
-- recomputed here — this is a percentile layer over existing numbers.
--
-- Deliberately additive. mv_player_radar, pos_cat and pos_pct_* are untouched,
-- so the player radar, the compare page and lib/utils/position.ts keep working
-- against the four-bucket taxonomy they're typed on. Widening pos_cat itself
-- would have rippled through RadarData.position_category, the compare stat
-- table, POSITION_LABEL and STAT_GROUPS — a lot of blast radius for a change
-- whose only consumer today is Grades.
--
-- The World Cup is unaffected: mv_wc_player_radar computes its own buckets
-- inline and never calls normalize_position_bucket().

-- ── Role taxonomy ────────────────────────────────────────────────────────
--
-- Eight roles. Left and right are merged — a left-back and a right-back do
-- the same job mirrored, and splitting them would halve already-thin pools
-- for no analytical gain.
--
-- Returns NULL rather than guessing, exactly as normalize_position_bucket()
-- does. A player we can't place is left out of the grades rather than being
-- quietly graded against the wrong peers, which is the whole point of this
-- migration.
create or replace function public.normalize_player_role(p_position text)
returns text
language plpgsql
immutable
as $$
declare
  s text;
begin
  if p_position is null then
    return null;
  end if;

  s := lower(btrim(p_position));
  if s = '' then
    return null;
  end if;

  -- Goalkeeper first: 'gk' as a WhoScored code, or the full word.
  if s ~ '^gk( |$)' or position('keeper' in s) > 0 then
    return 'Goalkeeper';
  end if;

  -- Transfermarkt's granular labels are the reliable source and cover ~98%
  -- of rows. Order matters: the most specific string wins, so 'defensive
  -- midfield' is tested before the bare 'midfield' it contains.
  if position('centre-back' in s) > 0 or position('center-back' in s) > 0 then
    return 'Centre-Back';
  end if;
  if position('right-back' in s) > 0 or position('left-back' in s) > 0
     or position('full-back' in s) > 0 or position('wing-back' in s) > 0 then
    return 'Full-Back';
  end if;
  if position('defensive midfield' in s) > 0 then
    return 'Defensive Midfielder';
  end if;
  if position('attacking midfield' in s) > 0 then
    return 'Attacking Midfielder';
  end if;
  if position('winger' in s) > 0 then
    return 'Winger';
  end if;
  if position('centre-forward' in s) > 0 or position('center-forward' in s) > 0
     or position('striker' in s) > 0 then
    return 'Striker';
  end if;
  if position('central midfield' in s) > 0 or position('left midfield' in s) > 0
     or position('right midfield' in s) > 0 then
    return 'Central Midfielder';
  end if;

  -- Anything else — WhoScored's composite strings ("Defender (Left, Right),
  -- Midfielder (Right)"), short codes, bare 'Forward' — is genuinely
  -- ambiguous about ROLE even when the coarse bucket is obvious. About a
  -- dozen players per season. They keep their radar; they just don't get a
  -- role grade.
  return null;
end;
$$;

comment on function public.normalize_player_role(text) is
  'Fine-grained playing role for grade pooling. NULL when the role is ambiguous — never guessed. Distinct from normalize_position_bucket(), which stays at four buckets for the radar and compare pages.';


-- ── Role-pooled percentiles ──────────────────────────────────────────────
drop materialized view if exists public.mv_player_role_radar cascade;

create materialized view public.mv_player_role_radar as
with base as (
  select
    r.*,
    public.normalize_player_role(coalesce(p."position", '')) as role
  from public.mv_player_radar r
  join public.players p
    on p.lens_player_id = r.lens_player_id and p.deleted_at is null
)
select
  lens_player_id,
  competition_code,
  season_start_year,
  role,
  pos_cat,
  minutes,

  -- Within this competition-season, among players of the SAME role.
  round((percent_rank() over (w_role order by goals_p90)         * 100)::numeric, 1) as role_pct_goals,
  round((percent_rank() over (w_role order by npxg_p90)          * 100)::numeric, 1) as role_pct_npxg,
  round((percent_rank() over (w_role order by assists_p90)       * 100)::numeric, 1) as role_pct_assists,
  round((percent_rank() over (w_role order by xa_p90)            * 100)::numeric, 1) as role_pct_xa,
  round((percent_rank() over (w_role order by key_passes_p90)    * 100)::numeric, 1) as role_pct_key_passes,
  round((percent_rank() over (w_role order by xg_chain_p90)      * 100)::numeric, 1) as role_pct_xg_chain,
  round((percent_rank() over (w_role order by xg_buildup_p90)    * 100)::numeric, 1) as role_pct_xg_buildup,
  round((percent_rank() over (w_role order by shots_p90)         * 100)::numeric, 1) as role_pct_shots,
  round((percent_rank() over (w_role order by take_ons_p90)      * 100)::numeric, 1) as role_pct_take_ons,
  round((percent_rank() over (w_role order by passes_p90)        * 100)::numeric, 1) as role_pct_passes,
  round((percent_rank() over (w_role order by pass_accuracy)     * 100)::numeric, 1) as role_pct_pass_accuracy,
  round((percent_rank() over (w_role order by prog_passes_p90)   * 100)::numeric, 1) as role_pct_prog_passes,
  round((percent_rank() over (w_role order by tackles_p90)       * 100)::numeric, 1) as role_pct_tackles,
  round((percent_rank() over (w_role order by aerials_p90)       * 100)::numeric, 1) as role_pct_aerials,
  round((percent_rank() over (w_role order by clearances_p90)    * 100)::numeric, 1) as role_pct_clearances,
  round((percent_rank() over (w_role order by interceptions_p90) * 100)::numeric, 1) as role_pct_interceptions,
  round((percent_rank() over (w_role order by recoveries_p90)    * 100)::numeric, 1) as role_pct_recoveries,
  round((percent_rank() over (w_role order by saves_p90)         * 100)::numeric, 1) as role_pct_saves,
  round((percent_rank() over (w_role order by sweeper_p90)       * 100)::numeric, 1) as role_pct_sweeper,
  round((percent_rank() over (w_role order by claims_p90)        * 100)::numeric, 1) as role_pct_claims,

  -- Same role, every competition we cover. Identical to the league scope
  -- while one league has data; it exists so cross-league comparison is a
  -- query change rather than a migration when La Liga lands.
  round((percent_rank() over (w_euro order by goals_p90)         * 100)::numeric, 1) as euro_role_pct_goals,
  round((percent_rank() over (w_euro order by npxg_p90)          * 100)::numeric, 1) as euro_role_pct_npxg,
  round((percent_rank() over (w_euro order by assists_p90)       * 100)::numeric, 1) as euro_role_pct_assists,
  round((percent_rank() over (w_euro order by xa_p90)            * 100)::numeric, 1) as euro_role_pct_xa,
  round((percent_rank() over (w_euro order by key_passes_p90)    * 100)::numeric, 1) as euro_role_pct_key_passes,
  round((percent_rank() over (w_euro order by xg_chain_p90)      * 100)::numeric, 1) as euro_role_pct_xg_chain,
  round((percent_rank() over (w_euro order by xg_buildup_p90)    * 100)::numeric, 1) as euro_role_pct_xg_buildup,
  round((percent_rank() over (w_euro order by shots_p90)         * 100)::numeric, 1) as euro_role_pct_shots,
  round((percent_rank() over (w_euro order by take_ons_p90)      * 100)::numeric, 1) as euro_role_pct_take_ons,
  round((percent_rank() over (w_euro order by passes_p90)        * 100)::numeric, 1) as euro_role_pct_passes,
  round((percent_rank() over (w_euro order by pass_accuracy)     * 100)::numeric, 1) as euro_role_pct_pass_accuracy,
  round((percent_rank() over (w_euro order by prog_passes_p90)   * 100)::numeric, 1) as euro_role_pct_prog_passes,
  round((percent_rank() over (w_euro order by tackles_p90)       * 100)::numeric, 1) as euro_role_pct_tackles,
  round((percent_rank() over (w_euro order by aerials_p90)       * 100)::numeric, 1) as euro_role_pct_aerials,
  round((percent_rank() over (w_euro order by clearances_p90)    * 100)::numeric, 1) as euro_role_pct_clearances,
  round((percent_rank() over (w_euro order by interceptions_p90) * 100)::numeric, 1) as euro_role_pct_interceptions,
  round((percent_rank() over (w_euro order by recoveries_p90)    * 100)::numeric, 1) as euro_role_pct_recoveries,
  round((percent_rank() over (w_euro order by saves_p90)         * 100)::numeric, 1) as euro_role_pct_saves,
  round((percent_rank() over (w_euro order by sweeper_p90)       * 100)::numeric, 1) as euro_role_pct_sweeper,
  round((percent_rank() over (w_euro order by claims_p90)        * 100)::numeric, 1) as euro_role_pct_claims

from base
where role is not null
window
  w_role as (partition by competition_code, season_start_year, role),
  w_euro as (partition by season_start_year, role);

create unique index if not exists mv_player_role_radar_pk
  on public.mv_player_role_radar (lens_player_id, competition_code, season_start_year);
create index if not exists mv_player_role_radar_role_idx
  on public.mv_player_role_radar (competition_code, season_start_year, role);

-- Public-read: grant to BOTH anon and authenticated. Granting only anon means
-- signed-in users get zero rows, which is how migration 0016 bit us before.
grant select on public.mv_player_role_radar to anon, authenticated;

comment on materialized view public.mv_player_role_radar is
  'Per-90 rates from mv_player_radar re-ranked within a fine-grained role, so a striker is measured against strikers. Feeds Flickstat Grades. Refresh whenever mv_player_radar is refreshed.';


-- ── Pool reader for the grade engine ─────────────────────────────────────
create or replace function public.get_player_role_percentile_pool(
  p_competition_code  text default null,
  p_season_start_year int default null,
  p_scope             text default 'league',
  p_min_minutes       int default 270
)
returns table (
  lens_player_id    uuid,
  name              text,
  slug              text,
  photo_url         text,
  team_name         text,
  role              text,
  competition_code  text,
  season_start_year smallint,
  minutes           integer,
  percentiles       jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.lens_player_id,
    p.name,
    p.normalized_name as slug,
    p.photo_url,
    x.provider_team_name as team_name,
    r.role,
    r.competition_code,
    r.season_start_year,
    r.minutes,
    case when p_scope = 'euro' then
      jsonb_build_object(
        'goals', r.euro_role_pct_goals, 'npxg', r.euro_role_pct_npxg,
        'assists', r.euro_role_pct_assists, 'xa', r.euro_role_pct_xa,
        'key_passes', r.euro_role_pct_key_passes,
        'xg_chain', r.euro_role_pct_xg_chain, 'xg_buildup', r.euro_role_pct_xg_buildup,
        'shots', r.euro_role_pct_shots, 'take_ons', r.euro_role_pct_take_ons,
        'passes', r.euro_role_pct_passes, 'pass_accuracy', r.euro_role_pct_pass_accuracy,
        'prog_passes', r.euro_role_pct_prog_passes, 'tackles', r.euro_role_pct_tackles,
        'aerials', r.euro_role_pct_aerials, 'clearances', r.euro_role_pct_clearances,
        'interceptions', r.euro_role_pct_interceptions,
        'recoveries', r.euro_role_pct_recoveries, 'saves', r.euro_role_pct_saves,
        'sweeper', r.euro_role_pct_sweeper, 'claims', r.euro_role_pct_claims
      )
    else
      jsonb_build_object(
        'goals', r.role_pct_goals, 'npxg', r.role_pct_npxg,
        'assists', r.role_pct_assists, 'xa', r.role_pct_xa,
        'key_passes', r.role_pct_key_passes,
        'xg_chain', r.role_pct_xg_chain, 'xg_buildup', r.role_pct_xg_buildup,
        'shots', r.role_pct_shots, 'take_ons', r.role_pct_take_ons,
        'passes', r.role_pct_passes, 'pass_accuracy', r.role_pct_pass_accuracy,
        'prog_passes', r.role_pct_prog_passes, 'tackles', r.role_pct_tackles,
        'aerials', r.role_pct_aerials, 'clearances', r.role_pct_clearances,
        'interceptions', r.role_pct_interceptions,
        'recoveries', r.role_pct_recoveries, 'saves', r.role_pct_saves,
        'sweeper', r.role_pct_sweeper, 'claims', r.role_pct_claims
      )
    end as percentiles
  from public.mv_player_role_radar r
  join public.players p
    on p.lens_player_id = r.lens_player_id and p.deleted_at is null
  left join lateral (
    select provider_team_name from public.player_external_ids
    where lens_player_id = r.lens_player_id and provider = 'transfermarkt'
    limit 1
  ) x on true
  where r.minutes >= p_min_minutes
    and (p_competition_code  is null or r.competition_code  = p_competition_code)
    and (p_season_start_year is null or r.season_start_year = p_season_start_year)
  order by r.role, r.minutes desc;
$$;

-- SECURITY DEFINER, matching the fix in 0052: these functions are read as
-- anon by the site, and a definer function that exposes only public player
-- metrics is safer than widening table grants to satisfy a join.
grant execute on function public.get_player_role_percentile_pool(text, int, text, int)
  to anon, authenticated;
