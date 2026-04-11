# Match Resolver — Populate `matches` + `match_external_ids`

## Goal
Create canonical match entries from WhoScored (master) and cross-link Understat matches by date + team names.

## Data Sources
- **WhoScored**: `whoscored_matches` — 380 rows (match_id, date, home, away, competition, season). No scores.
- **Understat**: `raw_understat_matches` — ~380 rows (match_id, date, home, away, home_goals, away_goals, season). Has scores.

## Approach
WhoScored is master (has `competition` field). For each WS match:
1. Insert into `matches` (canonical) with date, teams, competition, season
2. Insert WS external ID into `match_external_ids`
3. Find matching US match by **date + normalized team names**
4. If found → insert US external ID pointing to same `lens_match_id`, copy scores to canonical
5. After WS pass, sweep remaining unmatched US matches → create new canonical entries

## Tasks
- [ ] Task 1: Read both raw tables, count rows, check team name overlap → Verify: print WS teams vs US teams, identify mismatches
- [ ] Task 2: Build `match_resolver.py` in `resolver/` with WS-first pass + US cross-link → Verify: dry-run prints merge plan
- [ ] Task 3: Run match resolver → Verify: `matches` has ~380 rows, `match_external_ids` has ~760 (380 WS + 380 US)
- [ ] Task 4: Verify coverage — query unmatched US matches → Verify: 0 or near-0 orphan US matches
- [ ] Task 5: Update CLAUDE.md with match resolver status → Verify: phase marked complete

## Key Risks
- **Team name mismatch**: WS says "Manchester United", US might say "Manchester United" or different. Reuse `normalize_team()` + `TEAM_ALIASES` from player resolver.
- **Date off-by-one**: Late kickoffs might land on different calendar dates across providers. If date match fails, try ±1 day.
- **No scores in WS**: `whoscored_matches` has no score columns. Pull scores from US match when cross-linked. Matches with no US link get NULL scores.

## Done When
- [ ] `matches` table populated with all EPL matches
- [ ] `match_external_ids` has both WS and US mappings for each match
- [ ] Scores populated from Understat
