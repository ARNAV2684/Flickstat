-- Give La Liga's clubs (and England's promoted three) their WhoScored and
-- Understat names, so the league table stops losing most of its teams.
--
-- SYMPTOM
--
--   get_league_standings('LALIGA')  returned 4 clubs of 20.
--   get_league_standings('EPL')     returned 17 of 20.
--   Same for get_team_form_table and get_team_xg_table.
--
-- CAUSE
--
-- Those functions join teams to matches BY NAME. A club is in the table only
-- if one of its team_external_ids.provider_name values — or teams.name —
-- exactly equals matches.home_team or matches.away_team.
--
-- matches.home_team holds WHOSCORED names. teams.name holds TRANSFERMARKT
-- names, because Transfermarkt is what created the canonical clubs. For the
-- Premier League that gap was closed long ago by whoscored rows in
-- team_external_ids. La Liga has none: its clubs carry a transfermarkt row
-- and nothing else.
--
-- So "Atlético de Madrid" never matched "Atletico Madrid", and only the four
-- clubs spelled identically in both systems appeared:
-- Racing Santander, Rayo Vallecano, Real Madrid, Real Sociedad.
--
-- England's three are the same shape for a different reason: Coventry, Hull
-- and Ipswich were promoted, so they had no WhoScored alias from last season
-- and we hold them under their Transfermarkt names ("Coventry City").
--
-- WHY NOT JUST RE-RUN STEP 5
--
-- The team resolver builds these rows, and re-running it looks like the
-- obvious fix. It is not, for two reasons, both of which need fixing in code
-- separately:
--
--   extract_ws_team_names() is UNSCOPED. It reads every WhoScored team name
--   in the table, across both leagues and both seasons.
--
--   When a name does not match, the resolver creates a new canonical club
--   with country and league HARDCODED to "England" / "Premier League".
--
-- Run together, those would invent Spanish clubs filed as English ones. The
-- mapping below is written out instead: twenty decisions made once, checked
-- against the fixture list, and frozen. No matching happens at apply time.
--
-- Every pair was verified by similarity AND by eye. Three needed the second
-- look, because a plausible wrong answer existed:
--
--   "Barcelona"             -> FC Barcelona, not RCD Espanyol Barcelona
--   "Deportivo de A Coruna" -> Deportivo A Coruña, not Deportivo Alavés
--   "Deportivo Alaves"      -> Deportivo Alavés, not Deportivo A Coruña
--
-- Understat names are added in the same pass. Nothing needs them today, but
-- they are the same gap and will bite the first query that joins on them.
-- Osasuna has no Understat row yet — it has not appeared in a scraped match —
-- so it is absent here rather than guessed.

create temporary table _team_alias (
  canonical text,
  provider  text,
  alias     text,
  comp_code text
) on commit drop;

-- La Liga — WhoScored names, taken from raw_whoscored_matches
insert into _team_alias (canonical, provider, alias, comp_code) values
  ('Atlético de Madrid',     'whoscored', 'Atletico Madrid',        'LALIGA'),
  ('Athletic Bilbao',        'whoscored', 'Athletic Club',          'LALIGA'),
  ('CA Osasuna',             'whoscored', 'Osasuna',                'LALIGA'),
  ('Celta de Vigo',          'whoscored', 'Celta Vigo',             'LALIGA'),
  ('Deportivo A Coruña',     'whoscored', 'Deportivo de A Coruna',  'LALIGA'),
  ('Deportivo Alavés',       'whoscored', 'Deportivo Alaves',       'LALIGA'),
  ('Elche CF',               'whoscored', 'Elche',                  'LALIGA'),
  ('FC Barcelona',           'whoscored', 'Barcelona',              'LALIGA'),
  ('Getafe CF',              'whoscored', 'Getafe',                 'LALIGA'),
  ('Levante UD',             'whoscored', 'Levante',                'LALIGA'),
  ('Málaga CF',              'whoscored', 'Malaga',                 'LALIGA'),
  ('RCD Espanyol Barcelona', 'whoscored', 'Espanyol',               'LALIGA'),
  ('Real Betis Balompié',    'whoscored', 'Real Betis',             'LALIGA'),
  ('Sevilla FC',             'whoscored', 'Sevilla',                'LALIGA'),
  ('Valencia CF',            'whoscored', 'Valencia',               'LALIGA'),
  ('Villarreal CF',          'whoscored', 'Villarreal',             'LALIGA');

-- La Liga — Understat names, from raw_understat_matches
insert into _team_alias (canonical, provider, alias, comp_code) values
  ('Atlético de Madrid',     'understat', 'Atletico Madrid',      'LALIGA'),
  ('Athletic Bilbao',        'understat', 'Athletic Club',        'LALIGA'),
  ('Celta de Vigo',          'understat', 'Celta Vigo',           'LALIGA'),
  ('Deportivo A Coruña',     'understat', 'Deportivo La Coruna',  'LALIGA'),
  ('Deportivo Alavés',       'understat', 'Alaves',               'LALIGA'),
  ('Elche CF',               'understat', 'Elche',                'LALIGA'),
  ('FC Barcelona',           'understat', 'Barcelona',            'LALIGA'),
  ('Getafe CF',              'understat', 'Getafe',               'LALIGA'),
  ('Levante UD',             'understat', 'Levante',              'LALIGA'),
  ('Málaga CF',              'understat', 'Malaga',               'LALIGA'),
  ('RCD Espanyol Barcelona', 'understat', 'Espanyol',             'LALIGA'),
  ('Real Betis Balompié',    'understat', 'Real Betis',           'LALIGA'),
  ('Racing Santander',       'understat', 'Racing Santander',     'LALIGA'),
  ('Rayo Vallecano',         'understat', 'Rayo Vallecano',       'LALIGA'),
  ('Real Madrid',            'understat', 'Real Madrid',          'LALIGA'),
  ('Real Sociedad',          'understat', 'Real Sociedad',        'LALIGA'),
  ('Sevilla FC',             'understat', 'Sevilla',              'LALIGA'),
  ('Valencia CF',            'understat', 'Valencia',             'LALIGA'),
  ('Villarreal CF',          'understat', 'Villarreal',           'LALIGA');

-- Premier League — the promoted three, absent because they were in the
-- Championship when the existing aliases were built.
insert into _team_alias (canonical, provider, alias, comp_code) values
  ('Coventry City', 'whoscored', 'Coventry', 'EPL'),
  ('Hull City',     'whoscored', 'Hull',     'EPL'),
  ('Ipswich Town',  'whoscored', 'Ipswich',  'EPL');

-- Resolve each canonical name to a club that actually plays in that
-- competition this season. Scoping the lookup means a same-named club
-- elsewhere in the table cannot be picked up by accident.
insert into public.team_external_ids (lens_team_id, provider, external_id, provider_name)
select t.lens_team_id, a.provider, a.alias, a.alias
from _team_alias a
join public.competitions c              on c.code = a.comp_code
join public.seasons s                   on s.competition_id = c.competition_id
                                       and s.start_year = 2026
join public.team_competition_seasons tcs on tcs.season_id = s.season_id
join public.teams t                     on t.lens_team_id = tcs.lens_team_id
                                       and t.name = a.canonical
on conflict (provider, external_id) do nothing;
