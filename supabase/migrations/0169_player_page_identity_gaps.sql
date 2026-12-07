-- 0169: players whose page showed little or nothing although we hold their data.
--
-- Reported for Ayyoub Bouaddi (and suspected for Toni Martinez). An audit of
-- every 2026/27 player with WhoScored events found three faults; this fixes
-- them. (Toni Martinez is not one of them: his 2026/27 data is complete; La
-- Liga coverage simply starts this season, so he has no earlier seasons.)
--
-- 1. THE PAGE LANDED ON A DELETED DUPLICATE (4 players).
--    Migration 0123 merged seven footballers who existed twice: the duplicate
--    was soft-deleted and its provider ids moved to the survivor. But
--    get_player_by_slug matched on normalized_name with no deleted_at filter
--    and an unordered LIMIT 1, so for Ayyoub Bouaddi, Matteo Prati, Exequiel
--    Palacios and Nemanja Gudelj it returned the deleted half: no ids, so no
--    team, no stats, no shots, an empty page. It now skips deleted players and,
--    should two live players ever share a name, prefers the one with the most
--    provider links (then the oldest), so the choice is deterministic.
--    get_all_player_slugs listed deleted players too (the static params for
--    /player/[slug]); it now lists each live slug once.
--
-- 2. ONE PLAYER STILL EXISTED TWICE: George Hemmings (Aston Villa).
--    Same split as 0123: the Transfermarkt row (dob 2007-04-03, nationality)
--    and the WhoScored/Understat/BSD/FPL row (dob 2007-03-04, the same date
--    with day and month swapped, a known provider disagreement). Merged the
--    0123 way: Transfermarkt row survives, the other's ids move onto it, the
--    duplicate is soft-deleted.
--
-- 3. NO CURRENT CLUB (18 players with 2026/27 events).
--    players.current_team_id is only ever set from the Transfermarkt club. A
--    player created from WhoScored (academy call-ups, mostly La Liga: Rafita,
--    Cala, Lewis Koumas, Kostas Tsimikas...) has no Transfermarkt mapping, so
--    his club stayed null: no club or crest on his page, and he was missing
--    from the home page scatter, which joins on it.
--    refresh_current_team_from_whoscored() sets it, for players WITHOUT a
--    Transfermarkt mapping only, from the club of his latest WhoScored match.
--    Transfermarkt stays the authority wherever it knows the player. The daily
--    pipeline calls it.
--
-- NOT FIXED HERE: 23 WhoScored players with 2026/27 minutes have no canonical
-- player at all (Hugo Burcio, Unai Santos, Jose Antonio Morante...). Their
-- WhoScored profiles carry no date of birth and Transfermarkt has not scraped
-- them, and Phase 4b deliberately refuses to create a dob-less player (it
-- could never be reconciled with Transfermarkt later). The cure is a
-- Transfermarkt squad refresh, after which the resolver maps them.

-- ─── 1. Slug lookups skip deleted players ─────────────────────────────────
create or replace function public.get_player_by_slug(player_slug text)
 returns table(lens_player_id uuid, name text, normalized_name text, "position" text, nationality text,
               date_of_birth date, height text, current_international text, photo_url text, cutout_url text,
               team_name text, team_slug text, badge_url text, logo_url text, colour_primary text,
               colour_secondary text, player_id_us text, goals_us integer, assists_us integer, games_us integer,
               minutes_us integer, npxg_us double precision, xa_us double precision, npg_us integer,
               xg_chain_us double precision, xg_buildup_us double precision, key_passes_us integer,
               yellow_cards_us integer, red_cards_us integer, overall_rating_ws double precision, age_ws integer,
               height_ws text, positions_ws text, season_stats_ws jsonb, strengths_ws jsonb, weaknesses_ws jsonb,
               style_of_play_ws jsonb, market_value_tm text, contract_expires_tm date, citizenship_tm text, league text)
 language sql
 stable security definer
as $function$
  with me as (
    select p.*
    from players p
    where p.normalized_name = replace(player_slug, '-', ' ')
      and p.deleted_at is null
    order by (select count(*) from player_external_ids x where x.lens_player_id = p.lens_player_id) desc,
             p.created_at
    limit 1
  )
  select
    p.lens_player_id,
    p.name,
    p.normalized_name,
    p."position",
    p.nationality,
    p.date_of_birth,
    p.height,
    p.current_international,
    p.photo_url,
    p.cutout_url,
    t.name as team_name,
    replace(t.normalized_name, ' ', '-') as team_slug,
    t.badge_url,
    t.logo_url,
    t.colour_primary,
    t.colour_secondary,
    pei_us.external_id as player_id_us,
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
    ws.style_of_play_ws,
    tm.market_value_tm, tm.contract_expires_tm,
    tm.citizenship_tm,
    t.league
  from me p
  left join teams t on t.lens_team_id = p.current_team_id
  left join player_external_ids pei_us on pei_us.lens_player_id = p.lens_player_id and pei_us.provider = 'understat'
  left join v_display_us_profiles us on us.player_id_us = pei_us.external_id
  left join player_external_ids pei_ws on pei_ws.lens_player_id = p.lens_player_id and pei_ws.provider = 'whoscored'
  left join v_display_ws_profiles ws on ws.player_id_ws = pei_ws.external_id
  left join player_external_ids pei_tm on pei_tm.lens_player_id = p.lens_player_id and pei_tm.provider = 'transfermarkt'
  left join raw_transfermarkt_players tm on tm.player_id_tm = pei_tm.external_id
  limit 1;
$function$;

create or replace function public.get_all_player_slugs()
 returns table(slug text)
 language sql
 stable security definer
as $function$
  select distinct normalized_name from players where deleted_at is null order by normalized_name;
$function$;

-- ─── 2. Merge George Hemmings ──────────────────────────────────────────────
do $mig$
declare
  keeper constant uuid := '5ac0796f-db37-4ab8-8ba1-bc55c92b4e05';  -- Transfermarkt row
  loser  constant uuid := '95df0dfd-ef38-462a-a2d7-054f88d05581';  -- WhoScored/Understat/BSD/FPL row
begin
  if not exists (select 1 from players where lens_player_id = keeper and deleted_at is null)
     or not exists (select 1 from players where lens_player_id = loser and deleted_at is null) then
    raise notice 'George Hemmings pair not present and live; skipped';
    return;
  end if;

  update player_external_ids set lens_player_id = keeper where lens_player_id = loser;
  update player_aliases a set lens_player_id = keeper
   where a.lens_player_id = loser
     and not exists (select 1 from player_aliases k where k.lens_player_id = keeper and lower(k.alias) = lower(a.alias));
  delete from player_aliases where lens_player_id = loser;
  update media_players m set lens_player_id = keeper
   where m.lens_player_id = loser
     and not exists (select 1 from media_players k where k.lens_player_id = keeper and k.media_id = m.media_id);
  delete from media_players where lens_player_id = loser;
  update players k set
    date_of_birth   = coalesce(k.date_of_birth, l.date_of_birth),
    nationality     = coalesce(k.nationality, l.nationality),
    position        = coalesce(k.position, l.position),
    height          = coalesce(k.height, l.height),
    photo_url       = coalesce(k.photo_url, l.photo_url),
    cutout_url      = coalesce(k.cutout_url, l.cutout_url),
    current_team_id = coalesce(k.current_team_id, l.current_team_id)
  from players l
  where k.lens_player_id = keeper and l.lens_player_id = loser;
  update players set deleted_at = now() where lens_player_id = loser;
end
$mig$;

-- ─── 3. Current club from WhoScored when Transfermarkt does not know him ──
create or replace function public.refresh_current_team_from_whoscored()
returns int
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_n int;
begin
  with latest as (
    select distinct on (x.lens_player_id) x.lens_player_id, e.team_name_ws
    from raw_whoscored_events_players e
    join player_external_ids x on x.provider = 'whoscored' and x.external_id = e.player_id_ws
    join raw_whoscored_matches m on m.whoscored_match_id::text = e.match_id_ws
    where e.team_name_ws is not null
    order by x.lens_player_id, m.match_date desc
  ),
  target as (
    select l.lens_player_id,
           (select te.lens_team_id from team_external_ids te
             where te.provider = 'whoscored' and te.provider_name = l.team_name_ws limit 1) as team_id
    from latest l
    join players p on p.lens_player_id = l.lens_player_id and p.deleted_at is null
    where not exists (select 1 from player_external_ids t
                       where t.lens_player_id = l.lens_player_id and t.provider = 'transfermarkt')
  )
  update players p set current_team_id = t.team_id
  from target t
  where p.lens_player_id = t.lens_player_id
    and t.team_id is not null
    and p.current_team_id is distinct from t.team_id;
  get diagnostics v_n = row_count;
  return v_n;
end;
$function$;

revoke all on function public.refresh_current_team_from_whoscored() from public, anon, authenticated;

select public.refresh_current_team_from_whoscored();

-- Hemmings' stats now sit under the surviving id, and the 18 players have a
-- club: rebuild the views that key on both.
select public.refresh_percentile_floors();
select public.refresh_radar_caches();
