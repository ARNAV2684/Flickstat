-- Sprint C alignment: the "attack by flanks" component (flank-attack.tsx) is the
-- chosen dimension, not "territory"/zone-dominance. Rename the allowed value.
alter table public.pg_items drop constraint if exists pg_items_dimension_check;
alter table public.pg_items add constraint pg_items_dimension_check
  check (dimension in ('shot_map','flanks','pass_links','possession','shots_on_target','formation'));
