-- Round + per-match leaderboards for the prediction game.
-- "Round" = every group's matchday N (group stage) or a single knockout stage.
-- Derived live from wc_matches (no stored column → never stale).

-- 1) Each match → its round. Group matchday = kickoff-order within the group,
--    paired (2 games per matchday). Knockouts: one round per stage.
create or replace view public.pg_match_rounds
with (security_invoker = true) as
with ranked as (
  select m.match_no, m.wc_group_id,
    ceil(
      (row_number() over (partition by m.wc_group_id
                          order by m.kickoff_utc nulls last, m.match_no))::numeric / 2
    )::int as md
  from public.wc_matches m
  where m.stage = 'Group stage'
)
select match_no,
       'group-md' || md            as round_key,
       'Matchday ' || md           as round_label,
       md                          as round_order
from ranked
union all
select m.match_no,
  case m.stage when 'Round of 32' then 'r32' when 'Round of 16' then 'r16'
               when 'Quarter-final' then 'qf' when 'Semi-final' then 'sf'
               when 'Third place' then 'third' when 'Final' then 'final' end,
  case m.stage when 'Quarter-final' then 'Quarter-finals'
               when 'Semi-final' then 'Semi-finals' else m.stage end,
  case m.stage when 'Round of 32' then 4 when 'Round of 16' then 5
               when 'Quarter-final' then 6 when 'Semi-final' then 7
               when 'Third place' then 8 when 'Final' then 9 end
from public.wc_matches m
where m.stage <> 'Group stage';

grant select on public.pg_match_rounds to anon, authenticated, service_role;

-- 2) Leaderboard, scoped. null/null = Overall (same as pg_leaderboard); pass a
--    round_key OR a match_no to filter. Same honest math as pg_leaderboard
--    (entry totals + item-accuracy, no fan-out).
create or replace function public.pg_leaderboard_scoped(
  p_round_key text default null,
  p_match_no  int  default null
)
returns table(user_id uuid, matches_played bigint, total_points numeric, tactical_accuracy numeric)
language sql stable security invoker set search_path = '' as $$
  with scoped as (
    select e.id, e.user_id, e.total_score
    from public.pg_entries e
    where e.status = 'scored'
      and (p_match_no is null or e.match_no = p_match_no)
      and (p_round_key is null or e.match_no in (
            select r.match_no from public.pg_match_rounds r where r.round_key = p_round_key))
  ),
  totals as (
    select user_id, count(*) as matches_played,
           coalesce(sum(total_score), 0) as total_points
    from scoped group by user_id
  ),
  acc as (
    select s.user_id, round(avg(i.score), 1) as tactical_accuracy
    from scoped s join public.pg_items i on i.entry_id = s.id
    group by s.user_id
  )
  select t.user_id, t.matches_played, t.total_points, a.tactical_accuracy
  from totals t left join acc a on a.user_id = t.user_id;
$$;

grant execute on function public.pg_leaderboard_scoped(text, int) to anon, authenticated, service_role;

-- 3) Rounds that have at least one scored entry (for the Round selector).
create or replace function public.pg_available_rounds()
returns table(round_key text, round_label text, round_order int)
language sql stable security invoker set search_path = '' as $$
  select distinct r.round_key, r.round_label, r.round_order
  from public.pg_match_rounds r
  join public.pg_entries e on e.match_no = r.match_no and e.status = 'scored'
  order by r.round_order;
$$;

grant execute on function public.pg_available_rounds() to anon, authenticated, service_role;

-- 4) Matches that have a scored entry (for the Game selector dropdown), ordered
--    by round then match so the frontend can group them under round optgroups.
create or replace function public.pg_scored_matches()
returns table(match_no int, label text, round_label text, round_order int)
language sql stable security invoker set search_path = '' as $$
  select distinct m.match_no,
    coalesce(th.country_name, m.home_slot_label, 'TBD') || ' vs ' ||
    coalesce(ta.country_name, m.away_slot_label, 'TBD') as label,
    r.round_label, r.round_order
  from public.pg_entries e
  join public.wc_matches m on m.match_no = e.match_no
  left join public.wc_teams th on th.lens_wc_team_id = m.home_team_id
  left join public.wc_teams ta on ta.lens_wc_team_id = m.away_team_id
  join public.pg_match_rounds r on r.match_no = m.match_no
  where e.status = 'scored'
  order by r.round_order, m.match_no;
$$;

grant execute on function public.pg_scored_matches() to anon, authenticated, service_role;
