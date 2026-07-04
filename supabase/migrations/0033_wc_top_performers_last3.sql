-- get_wc_matchday_heroes now ranks on each player's most recent 3 finished
-- matches instead of their cumulative tournament totals. A player who
-- exploded in the group stage but has gone quiet since was outranking
-- in-form players under the old sum(...)-over-everything version — this
-- makes the hub's "Top Performers" section a form/recency read instead of
-- an all-time leaderboard. Same 5 categories, same output shape; only the
-- aggregation window changes.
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
  with dated as (
    select x.lens_wc_player_id, s.goals, s.goal_assist, s.total_tackle, s.interception,
           s.saves, s.minutes_played, s.rating,
           row_number() over (partition by x.lens_wc_player_id order by m.event_date desc) as rn
    from wc_raw_bsd_player_stats s
    join wc_player_external_ids x
      on x.provider = 'bsd' and x.external_id = s.bsd_player_id::text
    join wc_raw_bsd_matches m on m.bsd_event_id = s.bsd_event_id
    where m.status = 'finished'
  ),
  agg as (
    select lens_wc_player_id,
           sum(coalesce(goals, 0))::int                                as g,
           sum(coalesce(goal_assist, 0))::int                          as a,
           sum(coalesce(total_tackle, 0) + coalesce(interception, 0))::int as def,
           sum(coalesce(saves, 0))::int                                as sv,
           sum(coalesce(minutes_played, 0))::int                       as mins,
           round(avg(rating), 2)                                       as rating_avg
    from dated
    where rn <= 3
    group by lens_wc_player_id
  ),
  enriched as (
    select agg.*, pl.full_name, pl.normalized_name, pl.photo_url, pl.position,
           t.country_name, t.badge_url as nation_badge,
           t.colour_primary as nation_colour, t.normalized_name as nation_normalized,
           sm.slug
    from agg
    join wc_players pl
      on pl.lens_wc_player_id = agg.lens_wc_player_id and pl.deleted_at is null
    left join wc_teams t on t.lens_wc_team_id = pl.lens_wc_team_id
    left join wc_player_slug_map() sm on sm.lens_wc_player_id = pl.lens_wc_player_id
  )
  (select 'scorer'::text, lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Goals'::text, g::numeric
   from enriched where g > 0 order by g desc, rating_avg desc nulls last limit 1)
  union all
  (select 'creator', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Assists', a::numeric
   from enriched where a > 0 order by a desc, rating_avg desc nulls last limit 1)
  union all
  (select 'defender', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Tackles + Int', def::numeric
   from enriched where def > 0 order by def desc, rating_avg desc nulls last limit 1)
  union all
  (select 'keeper', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Saves', sv::numeric
   from enriched where sv > 0 order by sv desc, rating_avg desc nulls last limit 1)
  union all
  (select 'rated', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Avg Rating', rating_avg
   from enriched where rating_avg is not null and mins >= 90 order by rating_avg desc limit 1);
$$;

grant execute on function public.get_wc_matchday_heroes() to anon, authenticated;
