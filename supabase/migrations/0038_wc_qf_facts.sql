-- World Cup 2026 quarterfinalist facts. Additive to get_wc_fun_facts (0037) —
-- the tournament-wide records (biggest win, youngest scorer, etc.) stay true
-- forever regardless of who's eliminated, so they're kept as-is. This adds a
-- second, narrower set scoped to ONLY the 8 teams currently in the
-- quarter-finals, for ticker facts that build anticipation for the actual
-- QF kickoffs rather than just recapping old records.
--
-- Returns null once there are no resolved quarter-final teams (pre-bracket,
-- or between tournaments) — the frontend simply doesn't render this half of
-- the ticker in that case.
create or replace function public.get_wc_qf_facts()
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_qf_team_ids uuid[];
  v_combined_goals int;
  v_top_scorer_player text;
  v_top_scorer_team text;
  v_top_scorer_goals int;
  v_best_defense_team text;
  v_best_defense_conceded int;
begin
  select array_agg(distinct tid) into v_qf_team_ids
  from (
    select home_team_id as tid from wc_matches where stage = 'Quarter-final' and home_team_id is not null
    union
    select away_team_id as tid from wc_matches where stage = 'Quarter-final' and away_team_id is not null
  ) t;

  if v_qf_team_ids is null or array_length(v_qf_team_ids, 1) = 0 then
    return null;
  end if;

  -- Combined goals scored BY these 8 teams across every match they've
  -- played this tournament (not just their QF tie).
  select coalesce(sum(g), 0)::int into v_combined_goals
  from (
    select home_score as g from wc_matches
    where status = 'finished' and home_team_id = any(v_qf_team_ids) and home_score is not null
    union all
    select away_score as g from wc_matches
    where status = 'finished' and away_team_id = any(v_qf_team_ids) and away_score is not null
  ) goals;

  -- Top scorer among players whose team is still in the quarter-finals.
  select pl.full_name, t.country_name, sum(coalesce(s.goals, 0))::int
  into v_top_scorer_player, v_top_scorer_team, v_top_scorer_goals
  from wc_raw_bsd_player_stats s
  join wc_player_external_ids x on x.provider = 'bsd' and x.external_id = s.bsd_player_id::text
  join wc_players pl on pl.lens_wc_player_id = x.lens_wc_player_id
  join wc_teams t on t.lens_wc_team_id = pl.lens_wc_team_id
  where pl.lens_wc_team_id = any(v_qf_team_ids)
  group by pl.full_name, t.country_name
  order by sum(coalesce(s.goals, 0)) desc
  limit 1;

  -- Tightest defense: fewest goals CONCEDED across all matches played by
  -- each of the 8 teams (their opponent's score in every match).
  with conceded as (
    select home_team_id as tid, away_score as against from wc_matches
    where status = 'finished' and home_team_id = any(v_qf_team_ids) and away_score is not null
    union all
    select away_team_id as tid, home_score as against from wc_matches
    where status = 'finished' and away_team_id = any(v_qf_team_ids) and home_score is not null
  ),
  by_team as (
    select tid, sum(against) as total_against
    from conceded
    group by tid
  )
  select t.country_name, bt.total_against
  into v_best_defense_team, v_best_defense_conceded
  from by_team bt
  join wc_teams t on t.lens_wc_team_id = bt.tid
  order by bt.total_against asc
  limit 1;

  return jsonb_build_object(
    'combined_goals', v_combined_goals,
    'top_scorer_player', v_top_scorer_player,
    'top_scorer_team', v_top_scorer_team,
    'top_scorer_goals', v_top_scorer_goals,
    'best_defense_team', v_best_defense_team,
    'best_defense_conceded', v_best_defense_conceded
  );
end;
$$;

grant execute on function public.get_wc_qf_facts() to anon, authenticated;
