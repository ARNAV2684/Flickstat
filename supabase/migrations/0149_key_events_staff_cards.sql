-- 0149: a booking for the bench reads "Coaching staff", not "Unknown".
--
-- After 0148 named every unlinked player, 72 "Unknown" entries were still
-- left in match timelines (EPL 2025/26: 50, EPL 2026/27: 7, LaLiga 2026/27:
-- 15). Every one is a Card event with NO player id: WhoScored records cards
-- shown to managers and coaching staff, who have no player id, at pitch
-- position (0, 0). Spot-checked: Chelsea v Liverpool (2025-10-04), a second
-- yellow at 96' for Chelsea, is Enzo Maresca's dismissal for celebrating the
-- late winner.
--
-- WhoScored does not say WHICH member of staff, so the label says what is
-- known and no more. Only a card with no player id is relabelled; anything
-- else unnamed still reads "Unknown", so a real gap stays visible.

do $$
declare
  def text;
  old_expr constant text :=
    'coalesce(p.name, ws_player_display_name(re.player_id_ws), ''Unknown'') as player_name';
  new_expr constant text :=
    'coalesce(p.name, ws_player_display_name(re.player_id_ws), '
    || 'case when re.event_type = ''Card'' and re.player_id_ws is null then ''Coaching staff'' end, '
    || '''Unknown'') as player_name';
begin
  select pg_get_functiondef(p.oid) into def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'get_match_key_events';
  if (length(def) - length(replace(def, old_expr, ''))) / length(old_expr) <> 1 then
    raise exception 'get_match_key_events: expected 0148 name expression not found exactly once';
  end if;
  execute replace(def, old_expr, new_expr);
end $$;
