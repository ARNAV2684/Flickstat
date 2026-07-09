-- get_wc_matchday_heroes, round 4. 0035's single-matchday window was too
-- narrow: on a day with a scoreless/assist-less match (e.g. a 0-0 knockout
-- decided on penalties), NO player has form_g > 0 or form_a > 0, so the
-- 'scorer' and 'creator' subqueries return zero rows and those categories
-- silently vanish from the carousel entirely (only defender/keeper/rated
-- survive, since tackles/interceptions/rating are almost always non-zero).
--
-- e.g. 2026-07-08 (Switzerland-Colombia, 0-0 on pens) has zero goals/assists,
-- so Messi's 8 tournament goals from Argentina's 2026-07-07 match couldn't
-- surface anywhere even though he clearly "stood out" this week.
--
-- Fix: widen the ranking pool from the single most recent matchday to the
-- most recent matchday PLUS the calendar day immediately before it (IST).
-- If today is the 8th, pool matches from the 7th AND 8th; once a newer
-- matchday appears the window rolls forward with it (9th+10th, etc.). Same
-- rules as before otherwise: stat_value is still always the player's full
-- tournament total, never the window's contribution.
create or replace function public.get_wc_matchday_heroes()
returns table (
  category text, lens_wc_player_id uuid, slug text, full_name text,
  normalized_name text, photo_url text, pos text,
  country_name text, nation_badge text, nation_colour text, nation_normalized text,
  stat_label text, stat_value numeric
)
language sql
security invoker
stable
set search_path = public
as $$
  with latest_day as (
    select max((event_date at time zone 'Asia/Kolkata')::date) as d
    from wc_raw_bsd_matches
    where status = 'finished'
  ),
  dated as (
    select x.lens_wc_player_id, s.goals, s.goal_assist, s.total_tackle, s.interception,
           s.saves, s.minutes_played, s.rating,
           (m.event_date at time zone 'Asia/Kolkata')::date >= (select d - 1 from latest_day) as in_window
    from wc_raw_bsd_player_stats s
    join wc_player_external_ids x
      on x.provider = 'bsd' and x.external_id = s.bsd_player_id::text
    join wc_raw_bsd_matches m on m.bsd_event_id = s.bsd_event_id
    where m.status = 'finished'
  ),
  -- Ranking key: only the two most recent calendar days' game(s).
  form as (
    select d.lens_wc_player_id,
           sum(coalesce(d.goals, 0))::int                                     as g,
           sum(coalesce(d.goal_assist, 0))::int                               as a,
           sum(coalesce(d.total_tackle, 0) + coalesce(d.interception, 0))::int as def,
           sum(coalesce(d.saves, 0))::int                                     as sv,
           sum(coalesce(d.minutes_played, 0))::int                            as mins,
           round(avg(d.rating), 2)                                            as rating_avg
    from dated d
    where d.in_window
    group by d.lens_wc_player_id
  ),
  -- Headline numbers — full tournament totals, unwindowed.
  totals as (
    select lens_wc_player_id,
           sum(coalesce(goals, 0))::int                                as g,
           sum(coalesce(goal_assist, 0))::int                          as a,
           sum(coalesce(total_tackle, 0) + coalesce(interception, 0))::int as def,
           sum(coalesce(saves, 0))::int                                as sv,
           round(avg(rating), 2)                                       as rating_avg
    from dated
    group by lens_wc_player_id
  ),
  enriched as (
    select form.lens_wc_player_id, form.mins,
           form.g as form_g, form.a as form_a, form.def as form_def,
           form.sv as form_sv, form.rating_avg as form_rating,
           totals.g as total_g, totals.a as total_a, totals.def as total_def,
           totals.sv as total_sv, totals.rating_avg as total_rating,
           pl.full_name, pl.normalized_name, pl.photo_url, pl.position,
           t.country_name, t.badge_url as nation_badge,
           t.colour_primary as nation_colour, t.normalized_name as nation_normalized,
           sm.slug
    from form
    join totals on totals.lens_wc_player_id = form.lens_wc_player_id
    join wc_players pl
      on pl.lens_wc_player_id = form.lens_wc_player_id and pl.deleted_at is null
    left join wc_teams t on t.lens_wc_team_id = pl.lens_wc_team_id
    left join wc_player_slug_map() sm on sm.lens_wc_player_id = pl.lens_wc_player_id
  )
  (select 'scorer'::text, lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Goals'::text, total_g::numeric
   from enriched where form_g > 0 order by form_g desc, form_rating desc nulls last limit 1)
  union all
  (select 'creator', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Assists', total_a::numeric
   from enriched where form_a > 0 order by form_a desc, form_rating desc nulls last limit 1)
  union all
  (select 'defender', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Tackles + Int', total_def::numeric
   from enriched where form_def > 0 order by form_def desc, form_rating desc nulls last limit 1)
  union all
  (select 'keeper', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Saves', total_sv::numeric
   from enriched where form_sv > 0 order by form_sv desc, form_rating desc nulls last limit 1)
  union all
  (select 'rated', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Avg Rating', total_rating
   from enriched where form_rating is not null and mins >= 90 order by form_rating desc limit 1);
$$;

grant execute on function public.get_wc_matchday_heroes() to anon, authenticated;
