-- Make "This Week's Top Performers" cover one gameweek, not eight days.
--
-- The five get_gameweek_top_* leaders windowed on
--
--   match_date BETWEEN (latest - lookback_days) AND latest
--
-- which with the default of 7 is EIGHT calendar days, inclusive at both ends.
-- A round that finishes on a Sunday therefore also pulls in the previous
-- round's Sunday fixtures: Haaland was credited with three goals for a
-- gameweek in which he scored two, the third being the week before's.
--
-- The canonical matches table has no round number (FPL's `event` would give
-- one, but only for EPL, and this section serves every league), so the
-- gameweek is derived from the calendar instead: the latest run of
-- CONSECUTIVE match days, capped at four days (Fri-Mon). One empty day ends a
-- round, which is what separates a Sunday from a Tuesday/Wednesday midweek
-- round. The known miss is a rescheduled game played the day after a round
-- ends, which joins that round; that is rare and far better than every
-- weekend-to-weekend overlap.
--
-- `lookback_days` stays in the signatures so the RPCs and their callers do
-- not change shape, but it no longer affects the window.
--
-- As in 0067 the bodies are patched in place, because four of the five were
-- never written into a migration. The rewrite is asserted per function: if
-- any body does not contain the window expression we expect, the migration
-- raises and nothing is changed, rather than half-applying.

create or replace function public.gameweek_window_start(
  p_competition_code text,
  p_end date
)
returns date
language sql
stable
set search_path to 'public'
as $function$
  with days as (
    select distinct m.match_date as d
    from v_display_matches m
    where m.competition_code = p_competition_code
      and m.home_score is not null
      and m.match_date between p_end - 3 and p_end
  ),
  gaps as (
    select d, d - lag(d) over (order by d) as gap
    from days
  )
  -- Start of the last unbroken run: the latest day with no match the day
  -- before it (or the earliest day inside the four-day cap).
  select coalesce(max(d) filter (where gap is null or gap > 1), p_end)
  from gaps;
$function$;

-- Only ever called from inside the SECURITY DEFINER leaders.
revoke execute on function public.gameweek_window_start(text, date) from public, anon, authenticated;

do $$
declare
  pat constant text :=
    '\((win\.d|\(SELECT d FROM win\))\s*-\s*\(lookback_days\s*\*\s*INTERVAL\s*''1 day''\)\)::date';
  r record;
  def text;
  n int;
  patched int := 0;
begin
  for r in
    select p.oid, p.proname
    from pg_proc p
    join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.proname like 'get\_gameweek\_top\_%'
  loop
    def := pg_get_functiondef(r.oid);
    n := regexp_count(def, pat, 1, 'i');
    if n = 0 then
      raise exception '%: gameweek window expression not found, refusing to patch', r.proname;
    end if;

    def := regexp_replace(def, pat, 'gameweek_window_start(p_competition_code, \1)', 'gi');
    if def ~* 'lookback_days\s*\*' then
      raise exception '%: lookback_days arithmetic left over after patching', r.proname;
    end if;

    execute def;
    patched := patched + 1;
    raise notice '%: % window expression(s) replaced', r.proname, n;
  end loop;

  if patched <> 5 then
    raise exception 'expected 5 gameweek leader functions, patched %', patched;
  end if;
end $$;
