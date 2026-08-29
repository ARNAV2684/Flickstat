-- Scope the player page's aggregate event stats to one season.
--
-- The last of the eleven. Same scope CTE as 0088-0090; see 0087 for the
-- reasoning. This one drives the Advanced Stats panel -- passes, tackles,
-- aerials, cards, crosses, box entries -- so unscoped it was printing a
-- two-season career total under a heading that reads as current form.
--
-- Nothing else about the function changes: the FILTER clauses, the WhoScored
-- foul convention and the geometric pass definitions are all as they were.

drop function if exists public.get_player_event_stats(uuid);

create or replace function public.get_player_event_stats(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(total_passes bigint, successful_passes bigint, key_passes_event bigint, progressive_passes bigint, total_tackles bigint, successful_tackles bigint, total_aerials bigint, successful_aerials bigint, clearances bigint, interceptions bigint, ball_recoveries bigint, saves bigint, claims bigint, keeper_sweeper bigint, punches bigint, smothers bigint, keeper_pickups bigint, total_take_ons bigint, successful_take_ons bigint, total_shots_event bigint, yellow_cards bigint, straight_red_cards bigint, second_yellow_cards bigint, fouls_committed bigint, fouls_won bigint, dispossessions bigint, challenges_lost bigint, blocked_passes bigint, passes_into_box bigint, passes_into_final_third bigint, crosses_attempted bigint, crosses_completed bigint, poss_in_pen_area bigint, subs_on bigint, subs_off bigint)
language sql
stable security definer
set search_path to 'public'
as $function$
  WITH scope AS (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  )
  SELECT
    COUNT(*) FILTER (WHERE e.event_type = 'Pass'),
    COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.outcome = 'Successful'),
    COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.is_key_pass = true),
    COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.is_progressive = true),
    COUNT(*) FILTER (WHERE e.event_type = 'Tackle'),
    COUNT(*) FILTER (WHERE e.event_type = 'Tackle' AND e.outcome = 'Successful'),
    COUNT(*) FILTER (WHERE e.event_type = 'Aerial'),
    COUNT(*) FILTER (WHERE e.event_type = 'Aerial' AND e.outcome = 'Successful'),
    COUNT(*) FILTER (WHERE e.event_type = 'Clearance'),
    COUNT(*) FILTER (WHERE e.event_type = 'Interception'),
    COUNT(*) FILTER (WHERE e.event_type = 'BallRecovery'),
    COUNT(*) FILTER (WHERE e.event_type = 'Save'),
    COUNT(*) FILTER (WHERE e.event_type = 'Claim'),
    COUNT(*) FILTER (WHERE e.event_type = 'KeeperSweeper'),
    COUNT(*) FILTER (WHERE e.event_type = 'Punch'),
    COUNT(*) FILTER (WHERE e.event_type = 'Smother'),
    COUNT(*) FILTER (WHERE e.event_type = 'KeeperPickup'),
    COUNT(*) FILTER (WHERE e.event_type = 'TakeOn'),
    COUNT(*) FILTER (WHERE e.event_type = 'TakeOn' AND e.outcome = 'Successful'),
    COUNT(*) FILTER (WHERE e.event_type IN ('MissedShots','SavedShot','ShotOnPost','Goal')),
    -- Discipline
    COUNT(*) FILTER (WHERE e.event_type = 'Card' AND e.card_type = 'Yellow'),
    COUNT(*) FILTER (WHERE e.event_type = 'Card' AND e.card_type = 'Red'),
    COUNT(*) FILTER (WHERE e.event_type = 'Card' AND e.card_type = 'SecondYellow'),
    -- WhoScored convention: Foul outcome=Unsuccessful => fouler, Successful => fouled.
    -- Verified empirically via fouls_committed > fouls_won for known frequent foulers (Casemiro 44/33).
    COUNT(*) FILTER (WHERE e.event_type = 'Foul' AND e.outcome = 'Unsuccessful'),
    COUNT(*) FILTER (WHERE e.event_type = 'Foul' AND e.outcome = 'Successful'),
    COUNT(*) FILTER (WHERE e.event_type = 'Dispossessed'),
    COUNT(*) FILTER (WHERE e.event_type = 'Challenge'),
    COUNT(*) FILTER (WHERE e.event_type = 'BlockedPass'),
    -- Geometric pass metrics - coordinates 0..100 normalised attacking left-to-right.
    -- Penalty area: end_x >= 83 AND |end_y - 50| <= 21. Final third: end_x >= 66.67.
    COUNT(*) FILTER (WHERE e.event_type='Pass' AND e.outcome='Successful' AND e.end_x >= 83 AND ABS(e.end_y - 50) <= 21),
    COUNT(*) FILTER (WHERE e.event_type='Pass' AND e.outcome='Successful' AND e.end_x >= 66.67 AND e.x < 66.67),
    -- Crosses: pass from wide channel into the box. Approximation; no qualifier flag exists.
    COUNT(*) FILTER (WHERE e.event_type='Pass' AND (e.y < 21 OR e.y > 79) AND e.end_x >= 83 AND ABS(e.end_y - 50) <= 21),
    COUNT(*) FILTER (WHERE e.event_type='Pass' AND e.outcome='Successful' AND (e.y < 21 OR e.y > 79) AND e.end_x >= 83 AND ABS(e.end_y - 50) <= 21),
    -- Possessions in opposition pen area = attacking touch events in the box.
    COUNT(*) FILTER (WHERE e.event_type IN ('Pass','BallTouch','TakeOn','Goal','MissedShots','SavedShot','ShotOnPost') AND e.x >= 83 AND ABS(e.y - 50) <= 21),
    COUNT(*) FILTER (WHERE e.event_type = 'SubstitutionOn'),
    COUNT(*) FILTER (WHERE e.event_type = 'SubstitutionOff')
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.external_id = e.player_id_ws
    AND pei.provider = 'whoscored'
  CROSS JOIN scope s
  WHERE pei.lens_player_id = p_lens_player_id
    AND e.competition_code = s.cc
    AND e.season_start_year = s.yr;
$function$;

grant execute on function public.get_player_event_stats(uuid, text, integer) to anon, authenticated;
