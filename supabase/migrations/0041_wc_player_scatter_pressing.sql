-- World Cup 2026 — add a "High Press Actions" column to get_wc_player_scatter
-- for the scatter's Pressing Leaderboard preset. Deliberately named "Successful
-- Defensive Actions" in the attacking third, not "Pressures" — WhoScored/Opta
-- has no event for a press attempt that doesn't end in a tackle/interception/
-- recovery, so this only counts the successful subset, same zone convention
-- (x >= 66) already validated against live data earlier this build.
--
-- Adding a column to a RETURNS TABLE function requires DROP + CREATE, not
-- CREATE OR REPLACE (Postgres rejects a return-type change on REPLACE).

drop function if exists public.get_wc_player_scatter(integer);

create function public.get_wc_player_scatter(min_minutes int default 180)
returns table(
  lens_wc_player_id uuid, slug text, full_name text, photo_url text, cutout_url text,
  pos_cat text, country_name text, nation_badge text, nation_colour text, nation_colour_secondary text,
  minutes integer, apps integer, goals integer, assists integer, npxg numeric, xa numeric,
  key_passes integer, total_passes integer, accurate_passes integer, pass_accuracy numeric,
  prog_passes integer, tackles_won integer, tackles_attempted integer,
  aerials_won integer, aerials_attempted integer, duels_won integer, duels_attempted integer,
  take_ons_completed integer, take_ons_attempted integer, high_press_actions integer
)
language sql stable set search_path to 'public'
as $function$
  with bsd as (
    select
      x.lens_wc_player_id as pid,
      sum(s.minutes_played) as minutes,
      count(*) filter (where s.minutes_played > 0) as apps,
      sum(coalesce(s.goals,0))::int as goals,
      sum(coalesce(s.goal_assist,0))::int as assists,
      round(sum(coalesce(s.expected_goals,0))::numeric, 2) as npxg,
      round(sum(coalesce(s.expected_assists,0))::numeric, 2) as xa,
      sum(coalesce(s.key_pass,0))::int as key_passes,
      sum(coalesce(s.total_pass,0))::int as total_passes,
      sum(coalesce(s.accurate_pass,0))::int as accurate_passes
    from wc_raw_bsd_player_stats s
    join wc_player_external_ids x
      on x.provider = 'bsd' and x.external_id = s.bsd_player_id::text
    group by x.lens_wc_player_id
  ),
  ws as (
    select
      x.lens_wc_player_id as pid,
      count(*) filter (where e.event_type = 'Pass' and e.is_progressive) as prog_passes,
      count(*) filter (where e.event_type = 'Tackle' and e.outcome = 'Successful') as tackles_won,
      count(*) filter (where e.event_type = 'Tackle') as tackles_attempted,
      count(*) filter (where e.event_type = 'Aerial' and e.outcome = 'Successful') as aerials_won,
      count(*) filter (where e.event_type = 'Aerial') as aerials_attempted,
      count(*) filter (where e.event_type = 'TakeOn' and e.outcome = 'Successful') as take_ons_completed,
      count(*) filter (where e.event_type = 'TakeOn') as take_ons_attempted,
      count(*) filter (
        where e.event_type in ('Tackle','Interception','BallRecovery')
          and e.outcome = 'Successful' and e.x >= 66
      ) as high_press_actions
    from wc_raw_whoscored_events_players e
    join wc_player_external_ids x
      on x.provider = 'whoscored' and x.external_id = e.player_id_ws
    group by x.lens_wc_player_id
  ),
  base as (
    select
      b.pid as lens_wc_player_id,
      p.full_name,
      p.photo_url,
      p.cutout_url,
      p.lens_wc_team_id,
      case
        when lower(p."position") ~ 'goalkeeper' then 'Goalkeeper'
        when lower(p."position") ~ '(forward|winger|striker)' then 'Forward'
        when lower(p."position") ~ '(back|defender)' then 'Defender'
        when lower(p."position") ~ 'midfield' then 'Midfielder'
        else 'Midfielder'
      end as pos_cat,
      b.minutes::int as minutes,
      b.apps::int as apps,
      b.goals,
      b.assists,
      b.npxg,
      b.xa,
      b.key_passes,
      b.total_passes,
      b.accurate_passes,
      case when b.total_passes > 0
        then round(b.accurate_passes::numeric / b.total_passes::numeric * 100, 1)
        else 0
      end as pass_accuracy,
      coalesce(w.prog_passes,0)::int as prog_passes,
      coalesce(w.tackles_won,0)::int as tackles_won,
      coalesce(w.tackles_attempted,0)::int as tackles_attempted,
      coalesce(w.aerials_won,0)::int as aerials_won,
      coalesce(w.aerials_attempted,0)::int as aerials_attempted,
      coalesce(w.tackles_won,0)::int + coalesce(w.aerials_won,0)::int as duels_won,
      coalesce(w.tackles_attempted,0)::int + coalesce(w.aerials_attempted,0)::int as duels_attempted,
      coalesce(w.take_ons_completed,0)::int as take_ons_completed,
      coalesce(w.take_ons_attempted,0)::int as take_ons_attempted,
      coalesce(w.high_press_actions,0)::int as high_press_actions
    from bsd b
    join wc_players p on p.lens_wc_player_id = b.pid and p.deleted_at is null
    left join ws w on w.pid = b.pid
    where b.minutes >= min_minutes
  )
  select
    base.lens_wc_player_id,
    sm.slug,
    base.full_name,
    base.photo_url,
    base.cutout_url,
    base.pos_cat,
    t.country_name,
    t.badge_url as nation_badge,
    t.colour_primary as nation_colour,
    t.colour_secondary as nation_colour_secondary,
    base.minutes,
    base.apps,
    base.goals,
    base.assists,
    base.npxg,
    base.xa,
    base.key_passes,
    base.total_passes,
    base.accurate_passes,
    base.pass_accuracy,
    base.prog_passes,
    base.tackles_won,
    base.tackles_attempted,
    base.aerials_won,
    base.aerials_attempted,
    base.duels_won,
    base.duels_attempted,
    base.take_ons_completed,
    base.take_ons_attempted,
    base.high_press_actions
  from base
  left join wc_teams t on t.lens_wc_team_id = base.lens_wc_team_id
  left join wc_player_slug_map() sm on sm.lens_wc_player_id = base.lens_wc_player_id
  order by base.minutes desc;
$function$;

grant execute on function public.get_wc_player_scatter(integer) to anon, authenticated;
