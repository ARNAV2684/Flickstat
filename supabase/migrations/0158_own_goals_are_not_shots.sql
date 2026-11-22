-- 0158: an own goal is not a shot, anywhere shots are counted.
--
-- Both providers file an own goal as a "shot" by the player who put the ball
-- in his own net (club_shots, 0156: Understat's own row, and BSD's flipped to
-- match). The match shot map already treats it as an own goal and leaves it
-- out of each team's shot total. These readers did not, so the same match
-- disagreed with itself: Ipswich 1-2 Bournemouth (7 Nov 2026) showed Ipswich
-- with 10 shots on the shot map and 11 in the team stats bar, the extra one
-- being Leif Davis's own goal.
--
-- Fixed here, by excluding is_own_goal rows where shots are COUNTED:
--   get_match_team_stats         shots (shots on target already excluded it)
--   get_match_flank_stats        shots per flank
--   get_team_fixture_details     shots and xG per match
--   get_gameweek_top_shooter     a player's shots in the gameweek
--   get_shots_by_player_ids      shots by Understat player id
--   get_shots_by_lens_player_ids shots by canonical player id
--   get_player_shots(text)       the legacy Understat-id player shot map
-- get_player_shots(uuid) has left own goals out since 0157.
--
-- Unchanged on purpose: get_match_shots (the map draws the own goal, marked
-- as one), get_match_key_events and get_team_fixture_details' goal list (an
-- own goal is still a goal, for the other team), and every xG sum (an own
-- goal carries 0 xG in both providers, 0156).
--
-- Each body is patched in place, as 0148 and 0149 did, and every replacement
-- is asserted to match exactly once; if a body has changed, this raises and
-- changes nothing.

do $$
declare
  patches constant text[][] := array[
    ['public.get_match_team_stats(text)',
     'WHERE lens_match_id = v_lens_match_id',
     'WHERE lens_match_id = v_lens_match_id AND NOT is_own_goal'],
    ['public.get_match_flank_stats(text)',
     'WHERE lens_match_id = v_lens_match_id',
     'WHERE lens_match_id = v_lens_match_id AND NOT is_own_goal'],
    ['public.get_team_fixture_details(uuid,text,integer)',
     'join club_shots s on s.lens_match_id = md.lens_match_id' || chr(10),
     'join club_shots s on s.lens_match_id = md.lens_match_id and not s.is_own_goal' || chr(10)],
    ['public.get_gameweek_top_shooter(integer,text)',
     'JOIN wm ON wm.lens_match_id = s.lens_match_id',
     'JOIN wm ON wm.lens_match_id = s.lens_match_id' || chr(10) || '    WHERE NOT s.is_own_goal'],
    ['public.get_shots_by_player_ids(text[])',
     'WHERE s.player_id_us = ANY(p_player_ids_us)',
     'WHERE s.player_id_us = ANY(p_player_ids_us) AND NOT s.is_own_goal'],
    ['public.get_shots_by_lens_player_ids(uuid[])',
     'where s.lens_player_id = any(p_lens_player_ids)',
     'where s.lens_player_id = any(p_lens_player_ids) and not s.is_own_goal'],
    ['public.get_player_shots(text,text,integer)',
     'WHERE s.player_id_us = p_player_id_us',
     'WHERE s.player_id_us = p_player_id_us AND NOT s.is_own_goal']
  ];
  def text;
  n int;
begin
  for i in 1 .. array_length(patches, 1) loop
    def := pg_get_functiondef(patches[i][1]::regprocedure);
    n := (length(def) - length(replace(def, patches[i][2], ''))) / length(patches[i][2]);
    if n <> 1 then
      raise exception '0158: % has the expected text % times, not once', patches[i][1], n;
    end if;
    execute replace(def, patches[i][2], patches[i][3]);
  end loop;
end
$$;
