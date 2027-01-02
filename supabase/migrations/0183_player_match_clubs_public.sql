-- 0183: the player page reads get_player_match_clubs too.
--
-- 0181 made it service-role only for the viz API. The player page now uses it
-- to split a mid-season mover's maps by club (a club switcher, the season
-- totals labelled as covering both), and the site reads with the anon key.
-- What it returns (which club a player played for in each match) is public,
-- so it gets the same grants as every other public read: anon AND
-- authenticated, or signed-in readers get nothing.

grant execute on function public.get_player_match_clubs(uuid, text, integer) to anon, authenticated;
