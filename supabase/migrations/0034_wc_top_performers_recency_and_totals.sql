-- get_wc_matchday_heroes fix, round 2. 0033 windowed ranking to each
-- player's last 3 matches but had two bugs:
--
-- 1. The displayed stat_value was the LAST-3-MATCH sum, not the player's
--    tournament total (e.g. Messi showed "4" goals — his last-3-match sum —
--    when his real tournament total is 7). The last-3 window should only
--    decide WHO wins each category (current form); the headline number
--    should always be the full-tournament total, same as before 0033.
--
-- 2. Ranking purely by "sum of a player's own last 3 matches" has no
--    concept of recency, so a keeper whose team was eliminated after the
--    group stage (3 matches played, then nothing) could keep beating a
--    keeper who is still playing and in form, just because their 3
--    historical matches summed higher. Fix: a player is only eligible if
--    their most recent match falls within 7 days of the tournament's
--    latest finished match — same recency convention already used by the
--    EPL "Gameweek Top X" RPCs (GameweekLeaderBase, 7-day window).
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
  with cutoff as (
    select max(event_date) - interval '7 days' as recent_since
    from wc_raw_bsd_matches
    where status = 'finished'
  ),
  dated as (
    select x.lens_wc_player_id, s.goals, s.goal_assist, s.total_tackle, s.interception,
           s.saves, s.minutes_played, s.rating, m.event_date,
           row_number() over (partition by x.lens_wc_player_id order by m.event_date desc) as rn
    from wc_raw_bsd_player_stats s
    join wc_player_external_ids x
      on x.provider = 'bsd' and x.external_id = s.bsd_player_id::text
    join wc_raw_bsd_matches m on m.bsd_event_id = s.bsd_event_id
    where m.status = 'finished'
  ),
  -- Current-form ranking key: last 3 matches, restricted to players who've
  -- actually played within the last 7 days of tournament action.
  form as (
    select d.lens_wc_player_id,
           sum(coalesce(d.goals, 0))::int                                     as g,
           sum(coalesce(d.goal_assist, 0))::int                               as a,
           sum(coalesce(d.total_tackle, 0) + coalesce(d.interception, 0))::int as def,
           sum(coalesce(d.saves, 0))::int                                     as sv,
           sum(coalesce(d.minutes_played, 0))::int                            as mins,
           round(avg(d.rating), 2)                                            as rating_avg
    from dated d
    where d.rn <= 3
    group by d.lens_wc_player_id
    having max(d.event_date) >= (select recent_since from cutoff)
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
