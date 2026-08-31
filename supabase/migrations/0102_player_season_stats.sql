-- Make the season toggle on a player page change the numbers.
--
-- Bruno Fernandes, 2025/26 tab:
--
--   GOALS 0    ASSISTS 0    xA 0.2    KEY PASSES 133
--   GOALS 0 - 0.00 per 90 - P88 vs 122 midfielders
--   "Top 12% of 122 midfielders - comfortably clear of the positional median."
--
-- He scored 9 and assisted 21 that season. The percentile is right; the
-- number it is describing is not. Zero goals is not the 88th percentile of
-- anything, and the card says both at once.
--
-- WHERE THE NUMBERS COME FROM
--
-- Every panel on the page takes a scope resolved from ?season= -- shots,
-- heatmap, passes, defensive actions, radar, appearances. One does not:
--
--   const player = await getPlayerBySlug(slug);   // no scope
--
-- get_player_by_slug(text) has no season parameter at all. It reads
-- v_display_us_profiles and v_display_ws_profiles, which expose only the
-- season display_season_id() resolves to -- one row per player, always the
-- current one. So goals/assists/xA/rating are frozen on 2026/27 no matter
-- which tab is selected, while everything around them moves.
--
-- That is why exactly one number in the row looked right: Key Passes is
-- read from get_player_event_stats (WhoScored events, correctly scoped),
-- and its neighbours are read from the unscoped profile. Bruno's 2025/26
-- card was showing 2026/27's single-appearance return -- 0 goals,
-- 0 assists, xA 0.166 rounded to 0.2 -- under a 2025/26 heading.
--
-- THE FIX
--
-- get_player_by_slug is left alone. It is called by generateMetadata and
-- has to run BEFORE the season list is known -- the page needs the player
-- to look up which seasons exist -- so it cannot take a scope without a
-- circular fetch. It stays the identity read: name, photo, club, position.
--
-- This adds a scoped companion for the season-varying half, read from the
-- raw tables rather than the display views, and the page merges it over
-- the profile once scope is resolved. Adding parameters to the existing
-- function would also have created a second overload -- Postgres keeps
-- both and every call then fails "function is not unique" (the trap 0191
-- had to correct) -- so a new name is the safer shape as well as the
-- clearer one.
--
-- Nothing here is season-agnostic: a WhoScored profile row is per
-- (player, competition, season), which is why overall_rating_ws and the
-- scouting lists come along rather than staying on the identity read.

create or replace function public.get_player_season_stats(
  p_lens_player_id uuid,
  p_competition_code text,
  p_season_start_year integer
)
returns table(
  goals_us integer,
  assists_us integer,
  games_us integer,
  minutes_us integer,
  npxg_us double precision,
  xa_us double precision,
  npg_us integer,
  xg_chain_us double precision,
  xg_buildup_us double precision,
  key_passes_us integer,
  yellow_cards_us integer,
  red_cards_us integer,
  overall_rating_ws double precision,
  age_ws integer,
  height_ws text,
  positions_ws text,
  season_stats_ws jsonb,
  strengths_ws jsonb,
  weaknesses_ws jsonb,
  style_of_play_ws jsonb
)
language sql
stable security definer
set search_path to 'public'
set statement_timeout to '15s'
as $function$
  select
    us.goals_us,
    us.assists_us,
    us.games_us,
    us.minutes_us,
    us.npxg_us,
    us.xa_us,
    us.npg_us,
    us.xg_chain_us,
    us.xg_buildup_us,
    us.key_passes_us,
    us.yellow_cards_us,
    us.red_cards_us,
    ws.overall_rating_ws,
    ws.age_ws,
    ws.height_ws,
    ws.positions_ws,
    ws.season_stats_ws,
    ws.strengths_ws,
    ws.weaknesses_ws,
    ws.style_of_play_ws
  from players p
  left join player_external_ids pei_us
    on pei_us.lens_player_id = p.lens_player_id and pei_us.provider = 'understat'
  left join raw_understat_player_profiles us
    on us.player_id_us = pei_us.external_id
   and us.competition_code = p_competition_code
   and us.season_start_year = p_season_start_year
  left join player_external_ids pei_ws
    on pei_ws.lens_player_id = p.lens_player_id and pei_ws.provider = 'whoscored'
  left join raw_whoscored_player_profiles ws
    on ws.player_id_ws = pei_ws.external_id
   and ws.competition_code = p_competition_code
   and ws.season_start_year = p_season_start_year
  where p.lens_player_id = p_lens_player_id
  limit 1;
$function$;

comment on function public.get_player_season_stats(uuid, text, integer) is
  'Season-varying half of a player profile, scoped to one competition-season. Companion to get_player_by_slug(), which carries identity (name, photo, club) and cannot take a scope because it runs before the season list is known. Exists because the player page fetched the whole profile unscoped: the season toggle moved every panel except the headline stat cards, so Bruno Fernandes'' 2025/26 tab showed 0 goals and 0 assists (his 2026/27 numbers after one appearance) next to a correctly-scoped 88th-percentile bar.';

grant execute on function public.get_player_season_stats(uuid, text, integer) to anon, authenticated;
