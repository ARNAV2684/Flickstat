-- World Cup 2026 homepage hero ticker, take 2. get_wc_hero_ticker (0029) fed
-- the hub's rotating ticker with analytics jargon (xA per 90, progressive
-- passes, avg press height, xG delta) — accurate, but unreadable to a casual
-- fan. Replaces it with plain "did you know?" facts anyone can understand at
-- a glance: goals so far, fastest goal, biggest win, wildest match, youngest
-- scorer, hat-tricks, shootouts, own goals. Same "live-updating text loop"
-- shape (one RPC, one jsonb payload), just simpler substance.
create or replace function public.get_wc_fun_facts()
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_matches_played int;
  v_total_goals int;
  v_avg_goals numeric;

  v_fastest_player text;
  v_fastest_minute int;
  v_fastest_team text;
  v_fastest_opponent text;

  v_win_team text;
  v_win_opponent text;
  v_win_score int;
  v_win_conceded int;

  v_craziest_home text;
  v_craziest_away text;
  v_craziest_home_score int;
  v_craziest_away_score int;
  v_craziest_total int;

  v_youngest_player text;
  v_youngest_team text;
  v_youngest_age int;

  v_hattrick_count int;
  v_hattrick_player text;
  v_hattrick_team text;

  v_shootout_count int;
  v_own_goal_count int;
begin
  -- 1. Goals so far + average per match.
  select count(*)::int,
         coalesce(sum(coalesce(home_score, 0) + coalesce(away_score, 0)), 0)::int
  into v_matches_played, v_total_goals
  from wc_matches
  where status = 'finished';

  v_avg_goals := case when v_matches_played > 0
    then round(v_total_goals::numeric / v_matches_played, 1)
    else 0 end;

  -- 2. Fastest goal (own goals excluded — a stray deflection isn't the fun
  -- "how quick was that" fact). is_home on a REGULAR/penalty shot is the
  -- scorer's own side (no benefiting-team flip needed, unlike own goals).
  select x.provider_player_name, s.minute,
         case when s.is_home then ht.country_name else at.country_name end,
         case when s.is_home then at.country_name else ht.country_name end
  into v_fastest_player, v_fastest_minute, v_fastest_team, v_fastest_opponent
  from wc_raw_bsd_shots s
  join wc_matches wm on wm.bsd_event_id = s.bsd_event_id
  left join wc_teams ht on ht.lens_wc_team_id = wm.home_team_id
  left join wc_teams at on at.lens_wc_team_id = wm.away_team_id
  left join wc_player_external_ids x on x.provider = 'bsd' and x.external_id = s.bsd_api_id::text
  where s.shot_type = 'goal' and s.goal_type <> 'own'
  order by s.minute asc nulls last, coalesce(s.added_time, 0) asc, s.bsd_shot_id asc
  limit 1;

  -- 3. Biggest win margin so far.
  select case when m.home_score > m.away_score then ht.country_name else at.country_name end,
         case when m.home_score > m.away_score then at.country_name else ht.country_name end,
         greatest(m.home_score, m.away_score), least(m.home_score, m.away_score)
  into v_win_team, v_win_opponent, v_win_score, v_win_conceded
  from wc_matches m
  left join wc_teams ht on ht.lens_wc_team_id = m.home_team_id
  left join wc_teams at on at.lens_wc_team_id = m.away_team_id
  where m.status = 'finished' and m.home_score is not null and m.away_score is not null
    and m.home_score <> m.away_score
  order by abs(m.home_score - m.away_score) desc, (m.home_score + m.away_score) desc
  limit 1;

  -- 4. Highest-scoring match so far.
  select ht.country_name, at.country_name, m.home_score, m.away_score,
         (m.home_score + m.away_score)
  into v_craziest_home, v_craziest_away, v_craziest_home_score, v_craziest_away_score, v_craziest_total
  from wc_matches m
  left join wc_teams ht on ht.lens_wc_team_id = m.home_team_id
  left join wc_teams at on at.lens_wc_team_id = m.away_team_id
  where m.status = 'finished' and m.home_score is not null and m.away_score is not null
  order by (m.home_score + m.away_score) desc
  limit 1;

  -- 5. Youngest goalscorer (most recent date_of_birth among scorers).
  select pl.full_name, t.country_name,
         date_part('year', age(current_date, pl.date_of_birth))::int
  into v_youngest_player, v_youngest_team, v_youngest_age
  from wc_raw_bsd_shots s
  join wc_player_external_ids x on x.provider = 'bsd' and x.external_id = s.bsd_api_id::text
  join wc_players pl on pl.lens_wc_player_id = x.lens_wc_player_id
  left join wc_teams t on t.lens_wc_team_id = pl.lens_wc_team_id
  where s.shot_type = 'goal' and s.goal_type <> 'own' and pl.date_of_birth is not null
  order by pl.date_of_birth desc
  limit 1;

  -- 6. Hat-tricks (3+ non-own goals by one player in one match). count(*)
  -- over() rides along with the top row so one query gets both the total
  -- and a headline example — an empty CTE just leaves everything NULL.
  with per_match as (
    select x.provider_player_name as pname,
           coalesce(t.country_name, 'their team') as team_name,
           count(*) as goals
    from wc_raw_bsd_shots s
    join wc_matches wm on wm.bsd_event_id = s.bsd_event_id
    left join wc_player_external_ids x on x.provider = 'bsd' and x.external_id = s.bsd_api_id::text
    left join wc_players pl on pl.lens_wc_player_id = x.lens_wc_player_id
    left join wc_teams t on t.lens_wc_team_id = pl.lens_wc_team_id
    where s.shot_type = 'goal' and s.goal_type <> 'own'
    group by x.provider_player_name, s.bsd_event_id, t.country_name
    having count(*) >= 3
  )
  select count(*) over(), pname, team_name
  into v_hattrick_count, v_hattrick_player, v_hattrick_team
  from per_match
  order by goals desc
  limit 1;

  -- 7. Penalty shootouts so far.
  select count(*)::int into v_shootout_count
  from wc_raw_bsd_matches where penalty_shootout is not null;

  -- 8. Own goals so far.
  select count(*)::int into v_own_goal_count
  from wc_raw_bsd_shots where goal_type = 'own';

  return jsonb_build_object(
    'matches_played', v_matches_played,
    'total_goals', v_total_goals,
    'avg_goals_per_match', v_avg_goals,
    'fastest_player', v_fastest_player,
    'fastest_minute', v_fastest_minute,
    'fastest_team', v_fastest_team,
    'fastest_opponent', v_fastest_opponent,
    'biggest_win_team', v_win_team,
    'biggest_win_opponent', v_win_opponent,
    'biggest_win_score', v_win_score,
    'biggest_win_conceded', v_win_conceded,
    'craziest_home', v_craziest_home,
    'craziest_away', v_craziest_away,
    'craziest_home_score', v_craziest_home_score,
    'craziest_away_score', v_craziest_away_score,
    'craziest_total', v_craziest_total,
    'youngest_player', v_youngest_player,
    'youngest_team', v_youngest_team,
    'youngest_age', v_youngest_age,
    'hattrick_count', coalesce(v_hattrick_count, 0),
    'hattrick_player', v_hattrick_player,
    'hattrick_team', v_hattrick_team,
    'shootout_count', coalesce(v_shootout_count, 0),
    'own_goal_count', coalesce(v_own_goal_count, 0)
  );
end;
$$;

grant execute on function public.get_wc_fun_facts() to anon, authenticated;
