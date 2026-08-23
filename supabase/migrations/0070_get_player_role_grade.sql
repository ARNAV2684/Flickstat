-- One player's role percentiles, plus where they sit among their peers.
--
-- The player page doesn't know which competition it is showing — it is
-- addressed by slug alone. Rather than teaching it, this resolves the
-- player's own competition-season from mv_player_role_radar and returns the
-- percentile map the grade engine needs.
--
-- role_size comes back too, because a grade means much more with its
-- denominator attached: "78" is a number, "78, measured against 51
-- strikers" is a claim someone can argue with.
--
-- The grade ITSELF is not computed here. The aspect weights live in
-- lib/utils/grades-club.ts, and restating them in SQL would create a second
-- definition of a Flickstat Grade free to drift from the one the
-- leaderboards and tier list use. This returns inputs only.
--
-- The 900-minute floor is deliberately NOT applied. A squad player should
-- still see their own profile; the floor exists for superlatives, not for a
-- player looking at their own page. minutes is returned so the caller can
-- caveat a small sample, which the card does.

create or replace function public.get_player_role_grade(p_slug text)
returns table (
  lens_player_id    uuid,
  role              text,
  competition_code  text,
  season_start_year smallint,
  minutes           integer,
  role_size         bigint,
  percentiles       jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  with me as (
    select r.*
    from public.mv_player_role_radar r
    join public.players p
      on p.lens_player_id = r.lens_player_id and p.deleted_at is null
    where p.normalized_name = replace(p_slug, '-', ' ')
    -- A player who appears in more than one competition-season resolves to
    -- the most recent one, matching what the rest of the page shows.
    order by r.season_start_year desc
    limit 1
  )
  select
    me.lens_player_id,
    me.role,
    me.competition_code,
    me.season_start_year,
    me.minutes,
    (select count(*) from public.mv_player_role_radar o
      where o.role = me.role
        and o.competition_code = me.competition_code
        and o.season_start_year = me.season_start_year) as role_size,
    jsonb_build_object(
      'goals', me.role_pct_goals, 'npxg', me.role_pct_npxg,
      'assists', me.role_pct_assists, 'xa', me.role_pct_xa,
      'key_passes', me.role_pct_key_passes,
      'xg_chain', me.role_pct_xg_chain, 'xg_buildup', me.role_pct_xg_buildup,
      'shots', me.role_pct_shots, 'take_ons', me.role_pct_take_ons,
      'passes', me.role_pct_passes, 'pass_accuracy', me.role_pct_pass_accuracy,
      'prog_passes', me.role_pct_prog_passes, 'tackles', me.role_pct_tackles,
      'aerials', me.role_pct_aerials, 'clearances', me.role_pct_clearances,
      'interceptions', me.role_pct_interceptions,
      'recoveries', me.role_pct_recoveries, 'saves', me.role_pct_saves,
      'sweeper', me.role_pct_sweeper, 'claims', me.role_pct_claims
    ) as percentiles
  from me;
$$;

grant execute on function public.get_player_role_grade(text) to anon, authenticated;
