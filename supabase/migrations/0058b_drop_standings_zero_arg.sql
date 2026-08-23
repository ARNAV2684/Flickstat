-- The pre-existing zero-argument get_league_standings() survived 0058,
-- because that migration used create-or-replace with a NEW signature rather
-- than replacing the old one. Postgres treated it as a second overload, so
-- a no-argument call matched both: "function is not unique".
--
-- Same failure mode as get_player_radar(uuid) in 0050. Adding a defaulted
-- argument to an existing function is never a replace.
drop function if exists public.get_league_standings();
