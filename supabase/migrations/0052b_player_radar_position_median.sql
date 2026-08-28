-- Add a positional median to get_player_radar, for the Full radar's
-- reference overlay.
--
-- WHY A MEDIAN NEEDS A DIFFERENT SCOPE THAN THE AXIS
--
-- The radar plots percentile ranks, so the median of the pool an axis is
-- ranked against is 50 on every axis, by construction — a circle, which
-- the chart already draws as its 50-ring. An overlay of that carries no
-- information.
--
-- What does carry information is a median from a DIFFERENT pool than the
-- axis. The Full radar ranks an outfielder against every outfielder in the
-- competition-season (full_pct_*), so overlaying the median of the
-- player's OWN POSITION on that same axis answers a question the chart
-- cannot currently answer: "the median defender sits at the 11th
-- percentile of all outfielders for goals — this one is at the 40th."
--
-- WHY THIS IS AN AGGREGATE AND NOT A RE-RANK
--
-- full_pct_* is percent_rank() over the outfield pool, which is monotonic
-- in the underlying shrunk rate. A median therefore commutes with it: the
-- median of full_pct_goals among defenders IS the outfield percentile of
-- the median defender's goal rate. No second ranking pass is needed, and
-- percentile_disc keeps the answer an actually-observed value rather than
-- an interpolated one that belongs to nobody.
--
-- GOALKEEPERS GET NULL, NOT ZEROES
--
-- full_pct_* is NULL for keepers by design (they aren't in the outfield
-- pool), so there is no all-outfield scale for a GK median to live on.
-- The function returns JSON null and the chart drops the overlay — the
-- same graceful-degradation rule the rest of the radar follows.
--
-- MV UNCHANGED. This only replaces the function, so no REFRESH is needed;
-- cached player pages do need a revalidate to pick the new field up.

create or replace function public.get_player_radar(
  p_lens_player_id  uuid,
  p_competition_code text default null,
  p_season_start_year int default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
DECLARE
  v_row            mv_player_radar%ROWTYPE;
  v_outfield_count BIGINT;
  v_peer_count     BIGINT;
  v_median         JSONB;
BEGIN
  SELECT * INTO v_row
  FROM mv_player_radar
  WHERE lens_player_id = p_lens_player_id
    AND (p_competition_code  IS NULL OR competition_code  = p_competition_code)
    AND (p_season_start_year IS NULL OR season_start_year = p_season_start_year)
  ORDER BY season_start_year DESC, minutes DESC
  LIMIT 1;

  IF v_row.lens_player_id IS NULL THEN
    RETURN '{}'::JSONB;
  END IF;

  -- Counts describe the pool this player's percentiles were ranked in,
  -- so they must be scoped to the same competition-season.
  SELECT COUNT(*) INTO v_outfield_count
  FROM mv_player_radar
  WHERE pos_cat <> 'Goalkeeper'
    AND competition_code = v_row.competition_code
    AND season_start_year = v_row.season_start_year;

  SELECT COUNT(*) INTO v_peer_count
  FROM mv_player_radar
  WHERE pos_cat = v_row.pos_cat
    AND competition_code = v_row.competition_code
    AND season_start_year = v_row.season_start_year;

  -- The median player of this position, on the all-outfield axis. Same
  -- eight keys as the `full` map, so the chart can pair them by key.
  IF v_row.pos_cat <> 'Goalkeeper' THEN
    SELECT jsonb_build_object(
      'goals',         percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_goals),
      'assists',       percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_assists),
      'key_passes',    percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_key_passes),
      'prog_passes',   percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_prog_passes),
      'shots',         percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_shots),
      'tackles',       percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_tackles),
      'interceptions', percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_interceptions),
      'recoveries',    percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_recoveries)
    ) INTO v_median
    FROM mv_player_radar
    WHERE pos_cat = v_row.pos_cat
      AND competition_code = v_row.competition_code
      AND season_start_year = v_row.season_start_year;
  END IF;

  RETURN jsonb_build_object(
    'position_category', v_row.pos_cat,
    'competition_code',  v_row.competition_code,
    'season_start_year', v_row.season_start_year,
    'minutes',           v_row.minutes,
    'outfield_count',    v_outfield_count,
    'peer_count',        v_peer_count,
    'full', jsonb_build_object(
      'goals',         COALESCE(v_row.full_pct_goals, 0),
      'assists',       COALESCE(v_row.full_pct_assists, 0),
      'key_passes',    COALESCE(v_row.full_pct_key_passes, 0),
      'prog_passes',   COALESCE(v_row.full_pct_prog_passes, 0),
      'shots',         COALESCE(v_row.full_pct_shots, 0),
      'tackles',       COALESCE(v_row.full_pct_tackles, 0),
      'interceptions', COALESCE(v_row.full_pct_interceptions, 0),
      'recoveries',    COALESCE(v_row.full_pct_recoveries, 0)
    ),
    -- JSON null for goalkeepers: there is no outfield scale for them.
    'position_median', v_median,
    'percentiles', jsonb_build_object(
      'goals',         v_row.pos_pct_goals,
      'npxg',          v_row.pos_pct_npxg,
      'assists',       v_row.pos_pct_assists,
      'xa',            v_row.pos_pct_xa,
      'key_passes',    v_row.pos_pct_key_passes,
      'xg_chain',      v_row.pos_pct_xg_chain,
      'xg_buildup',    v_row.pos_pct_xg_buildup,
      'shots',         v_row.pos_pct_shots,
      'take_ons',      v_row.pos_pct_take_ons,
      'passes',        v_row.pos_pct_passes,
      'pass_accuracy', v_row.pos_pct_pass_accuracy,
      'prog_passes',   v_row.pos_pct_prog_passes,
      'tackles',       v_row.pos_pct_tackles,
      'aerials',       v_row.pos_pct_aerials,
      'clearances',    v_row.pos_pct_clearances,
      'interceptions', v_row.pos_pct_interceptions,
      'recoveries',    v_row.pos_pct_recoveries,
      'saves',         v_row.pos_pct_saves,
      'sweeper',       v_row.pos_pct_sweeper,
      'claims',        v_row.pos_pct_claims
    )
  );
END;
$$;

grant execute on function public.get_player_radar(uuid, text, int) to anon, authenticated;

comment on function public.get_player_radar(uuid, text, int) is
  'Radar payload for one player-competition-season. `full` ranks an outfielder against every outfielder in the competition-season; `percentiles` ranks against same-position peers. `position_median` is the median player of this position expressed on the `full` scale — the Full radar''s reference overlay — and is null for goalkeepers, who have no outfield scale.';
