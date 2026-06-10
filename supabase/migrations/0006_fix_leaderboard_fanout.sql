-- Fix: pg_leaderboard joined pg_entries → pg_items, fanning out total_score
-- (summed once per item → N× inflated). Aggregate entry totals and item-level
-- accuracy separately, then join on user_id.

drop view if exists public.pg_leaderboard;

create view public.pg_leaderboard
with (security_invoker = on) as
with entry_totals as (
  select
    user_id,
    count(*)                         as matches_played,
    coalesce(sum(total_score), 0)    as total_points
  from public.pg_entries
  where status = 'scored'
  group by user_id
),
item_accuracy as (
  select
    e.user_id,
    round(avg(i.score)::numeric, 1)  as tactical_accuracy
  from public.pg_entries e
  join public.pg_items i on i.entry_id = e.id
  where e.status = 'scored'
  group by e.user_id
)
select
  t.user_id,
  t.matches_played,
  t.total_points,
  a.tactical_accuracy
from entry_totals t
left join item_accuracy a on a.user_id = t.user_id;

grant select on public.pg_leaderboard to anon, authenticated;
