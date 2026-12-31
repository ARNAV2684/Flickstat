-- 0181: get_player_match_clubs: which club a player played for in each match.
--
-- For the viz API's player cards (lib/viz/player-club.ts). A card for a
-- player who changed club mid-season must show ONE club: by default his
-- current club, his earlier club only when asked for (club=...). The player
-- event RPCs return both teams of each match but not his side, so this reads
-- his side from his own WhoScored events (team_name_ws) and maps that name to
-- the club through team_external_ids, as 0178 does for keepers (WhoScored
-- spells some clubs two ways: "Man City" / "Manchester City").
--
-- One row per match he has events in, named as the matches table names it,
-- so the API can key it the way the cards key matches (home|away|date).
-- Service role only: the API calls it server-side.

create or replace function public.get_player_match_clubs(
  p_lens_player_id uuid,
  p_competition_code text,
  p_season_start_year integer
)
returns table(home_team text, away_team text, match_date date, club_id uuid, club_name text, club_slug text, club_colour text)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with ws_names as (
    select distinct tei.lens_team_id, v.n
    from team_external_ids tei
    cross join lateral (values (tei.external_id), (tei.provider_name)) v(n)
    where tei.provider = 'whoscored' and v.n is not null
  ),
  pm as (
    select distinct ev.match_id_ws, ev.team_name_ws
    from raw_whoscored_events_players ev
    join player_external_ids pei
      on pei.provider = 'whoscored'
     and pei.external_id = ev.player_id_ws
     and pei.lens_player_id = p_lens_player_id
    where ev.competition_code = p_competition_code
      and ev.season_start_year = p_season_start_year
      and ev.match_id_ws is not null
      and ev.team_name_ws is not null
  )
  select m.home_team, m.away_team, m.match_date,
         t.lens_team_id, t.name, replace(t.normalized_name, ' ', '-'), t.colour_primary
  from pm
  join match_external_ids mei on mei.provider = 'whoscored' and mei.external_id = pm.match_id_ws
  join matches m on m.lens_match_id = mei.lens_match_id
  left join lateral (select n.lens_team_id from ws_names n where n.n = pm.team_name_ws limit 1) c on true
  left join teams t on t.lens_team_id = c.lens_team_id
  order by m.match_date;
$function$;

revoke all on function public.get_player_match_clubs(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.get_player_match_clubs(uuid, text, integer) to service_role;
