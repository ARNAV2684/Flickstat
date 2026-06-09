-- Profile / tactical-CV stats for a user, computed from scored predictions.
-- security invoker: runs with the caller's RLS. Scored entries/items + the
-- leaderboard view are world-readable, so global rank / "called it" work.

create or replace function public.pg_profile_stats(uid uuid)
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (
    select total_points, matches_played, tactical_accuracy
    from public.pg_leaderboard
    where user_id = uid
  ),
  rnk as (
    select count(*) + 1 as rank
    from public.pg_leaderboard
    where total_points > coalesce((select total_points from me), -1)
  ),
  spec as (
    select i.dimension, round(avg(i.score)::numeric, 1) as acc
    from public.pg_entries e
    join public.pg_items i on i.entry_id = e.id
    where e.user_id = uid and e.status = 'scored' and i.score is not null
    group by i.dimension
    order by acc desc nulls last
    limit 1
  ),
  called as (
    select count(*) as called_it
    from (
      select user_id,
             rank() over (partition by match_no order by total_score desc) as r
      from public.pg_entries
      where status = 'scored' and total_score is not null
    ) z
    where z.user_id = uid and z.r = 1
  )
  select json_build_object(
    'total_points', coalesce((select total_points from me), 0),
    'matches_played', coalesce((select matches_played from me), 0),
    'accuracy', (select tactical_accuracy from me),
    'rank', case when (select total_points from me) is null then null else (select rank from rnk) end,
    'specialist_dimension', (select dimension from spec),
    'specialist_accuracy', (select acc from spec),
    'called_it', coalesce((select called_it from called), 0)
  );
$$;

grant execute on function public.pg_profile_stats(uuid) to anon, authenticated;
