-- Sprint 0 / 5 of N — one trustworthy position bucket.
--
-- `players.position` is free text carrying at least three different
-- vocabularies: Transfermarkt labels ('Centre-Back', 'Right Winger'),
-- WhoScored short codes ('S', 'D S', 'F M', 'GK'), and compound strings
-- ('Defender (Centre, Right), Defensive Midfielder (C)'), plus nulls.
--
-- Every percentile and every Flickstat Grade is computed WITHIN a position
-- bucket, so a wrong bucket silently produces a wrong grade. The current
-- regex lives duplicated in mv_wc_player_radar, get_wc_player_scatter and
-- the frontend's wcPositionBucket(), and ends with `else 'Midfielder'` —
-- so anything it fails to match is quietly graded as a midfielder. Today
-- that includes a player whose position is literally 'GK'.
--
-- Two fixes here:
--
-- 1. FIRST-MENTION PRECEDENCE, not fixed keyword order. The old regex
--    checks forward/winger/striker before midfield, so 'Attacking
--    Midfielder (Centre, Left, Right), Forward' buckets as a Forward.
--    Both Transfermarkt and WhoScored list the PRIMARY position first, so
--    whichever keyword appears earliest in the string should win.
--
-- 2. NULL INSTEAD OF A SILENT GUESS. Unrecognisable input returns null.
--    A player with no bucket can be excluded from percentile pools and
--    shows up in an audit query — far better than being averaged into the
--    midfielder pool and handed a confident, wrong grade.
--
-- This function is the single source of truth. New multi-league views
-- should call it rather than re-implementing the regex a fourth time.

create or replace function public.normalize_position_bucket(p_position text)
returns text
language plpgsql
immutable
as $$
declare
  s        text;
  first_tok text;
  best     text := null;
  best_pos int  := 2147483647;
  hit      int;
begin
  if p_position is null then
    return null;
  end if;

  s := lower(btrim(p_position));
  if s = '' then
    return null;
  end if;

  -- WhoScored short codes: 'GK', 'S', 'D S', 'M S', 'F M', 'F S'.
  -- Whitespace-separated single letters, primary position first.
  if s ~ '^(gk|[dmfs])( +[dmfs])*$' then
    first_tok := split_part(s, ' ', 1);
    return case first_tok
      when 'gk' then 'Goalkeeper'
      when 'd'  then 'Defender'
      when 'm'  then 'Midfielder'
      when 'f'  then 'Forward'
      when 's'  then 'Forward'   -- striker
    end;
  end if;

  -- Full-text labels — earliest mention wins.
  hit := position('goalkeeper' in s);
  if hit > 0 and hit < best_pos then best_pos := hit; best := 'Goalkeeper'; end if;

  hit := position('keeper' in s);
  if hit > 0 and hit < best_pos then best_pos := hit; best := 'Goalkeeper'; end if;

  hit := position('midfield' in s);
  if hit > 0 and hit < best_pos then best_pos := hit; best := 'Midfielder'; end if;

  hit := position('defender' in s);
  if hit > 0 and hit < best_pos then best_pos := hit; best := 'Defender'; end if;

  hit := position('back' in s);   -- centre-back, right-back, sweeper-back
  if hit > 0 and hit < best_pos then best_pos := hit; best := 'Defender'; end if;

  hit := position('forward' in s);
  if hit > 0 and hit < best_pos then best_pos := hit; best := 'Forward'; end if;

  hit := position('winger' in s);
  if hit > 0 and hit < best_pos then best_pos := hit; best := 'Forward'; end if;

  hit := position('striker' in s);
  if hit > 0 and hit < best_pos then best_pos := hit; best := 'Forward'; end if;

  -- Deliberately null, not 'Midfielder'.
  return best;
end;
$$;

comment on function public.normalize_position_bucket(text) is
  'Canonical Goalkeeper/Defender/Midfielder/Forward bucket from free-text position. Earliest-mentioned keyword wins (providers list primary position first). Returns null on unrecognised input rather than guessing — callers should exclude nulls from percentile pools.';

-- Stored generated column: always in sync, no resolver change needed.
-- NOTE: generated columns do NOT recompute when the function changes. To
-- pick up an improved normalize_position_bucket():
--   alter table players drop column position_bucket;
--   -- then re-run this add-column statement
alter table public.players
  drop column if exists position_bucket;

alter table public.players
  add column position_bucket text
  generated always as (public.normalize_position_bucket("position")) stored;

create index if not exists players_position_bucket_idx
  on public.players (position_bucket);

comment on column public.players.position_bucket is
  'Generated from position via normalize_position_bucket(). Null means the raw position string was unrecognisable — audit and fix the source rather than defaulting it.';
