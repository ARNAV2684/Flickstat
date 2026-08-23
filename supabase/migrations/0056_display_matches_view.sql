-- One definition of "which season are we showing", shared by every reader.
--
-- get_competitions() (0055) already derives it. The hub RPCs did not — they
-- read public.matches with no competition or season filter at all, which
-- works only while the table holds exactly one competition-season.
--
-- That is about to stop being true, and NOT because of multi-league. The
-- first 2026/27 Premier League match would merge two seasons into one
-- standings table: 38 games played becomes 39, last season's points carry
-- forward, the title race shows a champion who won a year ago. The existing
-- single-league product breaks on its own opening weekend.
--
-- display_season_id() is the same rule as get_competitions(): the newest
-- season that has matches, falling back to the newest season. Defining it
-- once means the leagues index and the hub can never disagree about which
-- season is on screen.

create or replace function public.display_season_id(p_competition_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.season_id
  from public.seasons s
  left join lateral (
    select count(*) as n from public.matches mm where mm.season_id = s.season_id
  ) m on true
  where s.competition_id = p_competition_id
  order by (coalesce(m.n, 0) > 0) desc, s.start_year desc
  limit 1
$$;

comment on function public.display_season_id(uuid) is
  'The season a competition should currently display: newest with matches, else newest. Same rule as get_competitions() — keep them in step.';

-- Matches of every competition's display season, carrying the competition
-- code so callers can scope without another join. The display season is
-- resolved once per competition rather than per row.
create or replace view public.v_display_matches as
with ds as (
  select c.competition_id,
         c.code as competition_code,
         public.display_season_id(c.competition_id) as season_id
  from public.competitions c
)
select m.*, ds.competition_code
from public.matches m
join ds
  on ds.competition_id = m.competition_id
 and ds.season_id      = m.season_id;

comment on view public.v_display_matches is
  'public.matches narrowed to each competition''s display season, plus competition_code. Hub RPCs read this instead of matches so a new season cannot silently merge with the old one.';

grant select on public.v_display_matches to anon, authenticated;
