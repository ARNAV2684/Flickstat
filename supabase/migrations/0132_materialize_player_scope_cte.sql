-- 0132: stop re-running player_default_scope() once per output row.
--
-- Eleven player RPCs resolve their competition/season through a `scope` CTE
-- built from a LATERAL player_default_scope(). Postgres cannot see into that
-- function, so it inlines the CTE and the planner lands on a Nested Loop that
-- calls the function AGAIN FOR EVERY ROW RETURNED.
--
-- Measured on get_player_touch_events for one Premier League player, five runs
-- of each shape back to back in the same session:
--
--   before (plain CTE)     fastest 45ms   avg 173ms   slowest 686ms
--   after  (materialized)  fastest 45ms   avg  45ms   slowest  46ms
--
-- The best case was never the problem. The tail was: the planner sometimes
-- lands on a Nested Loop that re-runs player_default_scope() once per output
-- row (observed: loops=3870 on a 3,870-row result), and that is the run that
-- blows through anon's statement timeout while a build has the pool busy.
-- Materializing pins it to one call, which flattens the tail to the best case.
--
-- Same class of planner-opacity bug as 0126 (display_season_id).
--
-- MATERIALIZED changes only WHEN the CTE is evaluated, never its contents, so
-- this is applied as a surgical text patch to each live definition rather than
-- eleven hand-copied function bodies that could drift from what is deployed.
do $$
declare
  target text;
  src text;
  patched text;
  n int := 0;
  targets text[] := array[
    'get_goalkeeper_events',
    'get_goalkeeper_match_stats',
    'get_player_appearance_stats',
    'get_player_defensive_actions',
    'get_player_event_stats',
    'get_player_heatmap',
    'get_player_heatmap_filtered',
    'get_player_long_ball_stats',
    'get_player_passes',
    'get_player_shots',
    'get_player_touch_events'
  ];
begin
  foreach target in array targets loop
    for src in
      select pg_get_functiondef(p.oid)
      from pg_proc p
      join pg_namespace ns on ns.oid = p.pronamespace
      where ns.nspname = 'public'
        and p.prokind = 'f'
        and p.proname = target
    loop
      if src !~* 'with\s+scope\s+as\s*\(' then
        raise exception 'No plain "with scope as (" found in %; refusing to patch blind.', target;
      end if;

      patched := regexp_replace(src, 'with\s+scope\s+as\s*\(', 'with scope as materialized (', 'i');
      execute patched;
      n := n + 1;
    end loop;
  end loop;

  if n < array_length(targets, 1) then
    raise exception 'Patched only % function bodies, expected at least %.', n, array_length(targets, 1);
  end if;

  raise notice 'Materialized the scope CTE in % function bodies.', n;
end $$;
