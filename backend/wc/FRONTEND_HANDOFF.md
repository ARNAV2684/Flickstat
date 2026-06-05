# World Cup 2026 — Frontend Handoff Brief

> Context doc for building the **Flickstat WC 2026 frontend**. The backend data layer is
> **complete and validated**. This file is everything the frontend needs to render pages
> without re-deriving anything. (Backend details live in `backend/CLAUDE.md` "World Cup 2026"
> sections; this is the display-focused summary.)

## 1. What exists (backend is done)

Flickstat's World Cup 2026 is a **fully isolated `wc_`-prefixed pipeline** (zero shared rows with
the EPL/UCL data). Everything below is **loaded, validated, and queryable right now**:

| Data | Table | Rows | Status |
|---|---|---|---|
| Groups (A–L) | `wc_groups` | 12 | ✅ |
| National teams | `wc_teams` | 48 | ✅ badges/logos/colours |
| Players (final squads) | `wc_players` | 1246 | ✅ bio/value/caps/photos |
| — of which legends | `wc_players.is_legend` | 48 | ✅ WC-veteran tribute flag |
| Player photos | `wc_players.photo_url/cutout_url` | 1173 | ✅ (rest genuinely not on source) |
| Provider id bridges | `wc_player_external_ids` | tm 1246 / ws 1207 / tsdb 1212 | ✅ |
| Name aliases | `wc_player_aliases` | 206 | ✅ |
| Club-season form (raw) | `wc_raw_whoscored_player_profiles` | 1293 | ✅ `season_stats_ws` JSONB |
| All-time nation WC record | `wc_team_history` | 338 | ✅ 44 nations (4 debutants none) |
| Legend WC journeys | `wc_player_history` | 129 | ✅ 48 legends' past tournaments |
| Legend trophy cabinets | `wc_player_honours` | 398 | ✅ counts from TM, transparent PNGs |
| Full match schedule | `wc_matches` | 104 | ✅ 72 group + 32 knockout + bracket |
| Group standings | `wc_group_standings` | 48 | ✅ seeded at zero (live hook ready) |

**Tournament:** 48 teams, 12 groups of 4 → top 2 + 8 best-3rd → Round of 32 → R16 → QF → SF →
3rd place → Final. Kickoff **~June 11, 2026**; Final **July 19** (MetLife, East Rutherford).

## 2. How to read the data

- **Supabase project:** `Lens_EU`, project id **`oesmqklbdslpxfhsuwcv`** (Postgres 17, eu-central-1).
- **RLS:** every `wc_` table is **anon read-only** (`anon_read_*` SELECT policy). The frontend can
  read any `wc_` table directly with the **anon key** via supabase-js, OR call the RPCs (§5).
- **Images are already full public URLs** stored in the canonical columns — no path-building needed:
  - `wc_teams.badge_url` / `logo_url` (bucket `wc-sportsdb-teams`)
  - `wc_players.photo_url` (headshot) / `cutout_url` (transparent PNG) (bucket `wc-sportsdb-players`)
  - `wc_player_honours.trophy_url` (transparent trophy PNG) (bucket `wc-sportsdb-trophies`)
  - All three buckets are **public**.

## 3. Key table shapes (display columns)

**`wc_teams`**: `lens_wc_team_id`, `country_name`, `normalized_name`, `fifa_code`, `badge_url`,
`logo_url`, `colour_primary`, `colour_secondary`, `wc_group_id`.

**`wc_players`** (finals only — cut players are soft-deleted, so filter `deleted_at IS NULL`):
`lens_wc_player_id`, `full_name`, `first_name`, `last_name`, `position`, `date_of_birth`,
`nationality` (= their WC nation), `photo_url`, `cutout_url`, `market_value_eur` (bigint),
`club_team` (text, from WhoScored), `lens_wc_team_id`, `shirt_number`, `is_legend`,
`international_caps`, `international_goals`. (NULLs are genuine — handle gracefully.)

**`wc_team_history`** (per nation per edition): `lens_wc_team_id`, `tournament_year`, `finish`
(enum: Winner/Runner-up/Third/Fourth/Quarter-final/Round of 16/Round of 32/Group stage), `played`,
`won`, `drawn`, `lost`, `goals_for`, `goals_against`, `notable_note` (e.g. "Hosts", "as Czechoslovakia").

**`wc_player_history`** (legends only, past tournaments): `lens_wc_player_id`, `tournament_year`,
`appearances`/`goals`/`assists` (NULL — not sourced), `finish_with_team` (enum), `notable_note`
(e.g. "Golden Ball", "Golden Boot"). Use this for the "WC journey" strip on a legend's page.

**`wc_player_honours`** (legends only, trophy cabinet): `lens_wc_player_id`, `honour` (display name,
e.g. "Champions League", "Ballon d'Or"), `category` (`international`|`club`|`individual`),
`times_won` (correct count), `teams`, `seasons`, `trophy_url` (transparent PNG). Group by category
for display. Counts are TM-verified (correct).

**`wc_matches`** (104): `match_no` (FIFA 1–104), `stage` (Group stage/Round of 32/Round of 16/
Quarter-final/Semi-final/Third place/Final), `wc_group_id`, `home_team_id`/`away_team_id` (NULL for
knockouts until teams qualify), `home_slot_label`/`away_slot_label` (e.g. "Winner Group A",
"3rd Group C/E/F/H/I", "Winner Match 74" — show these when team ids are null), `kickoff_utc`
(group = exact; knockout = date-level, time TBD), `status` (scheduled/live/finished),
`home_score`/`away_score`, `stadium`, `feeds_into_match_id` (bracket linkage — drive the bracket UI),
`bsd_event_id` (live, later).

**`wc_group_standings`**: `wc_group_id`, `lens_wc_team_id`, `played`, `won`, `drawn`, `lost`,
`gf`, `ga`, `gd`, `points`, `rank_in_group`. (All zero pre-tournament; recomputed live.)

**Club-season form** (a player's current club stats): `wc_raw_whoscored_player_profiles.season_stats_ws`
(JSONB array of per-competition stat objects: apps/goals/assists/rating/etc.). Join via
`wc_player_external_ids` (provider='whoscored', external_id = `player_id_ws`).

## 4. Suggested pages → backing data

1. **Tournament hub** — 12 groups with standings (`wc_group_standings` + `wc_teams`), upcoming
   fixtures by matchday (`wc_matches` group stage), knockout bracket.
2. **Schedule / match center** — all 104 `wc_matches` by date; group matches show teams, knockout
   show slot labels until resolved.
3. **Knockout bracket** — visual bracket from `wc_matches` knockout rows + `feeds_into_match_id`.
4. **Team page** — header (badge/colours/group), squad (26 `wc_players` for that `lens_wc_team_id`),
   all-time WC record (`wc_team_history`), group fixtures + standing.
5. **Player page** — bio + photo/cutout + market value + caps/goals + club-season form
   (`season_stats_ws`). **If `is_legend`:** add the WC-journey strip (`wc_player_history`) + trophy
   cabinet (`wc_player_honours`, grouped by category).
6. **Legends showcase** — the 48 `is_legend` players as a tribute gallery.

## 5. RPCs (API layer) — partly built, decide the rest from frontend needs

**14 `get_wc_*` RPCs already exist** (from migration `wc_rpcs_v1`, predating most of our data) +
`wc_slugify`:

`get_wc_all_standings`, `get_wc_group_standings`, `get_wc_fixtures`, `get_wc_bracket`,
`get_wc_team_by_slug`, `get_wc_team_history`, `get_wc_player_full_profile`, `get_wc_player_history`,
`get_wc_match_full`, `get_wc_match_shots`, `get_wc_match_heatmap`, `get_wc_match_pass_network`,
`get_wc_live_snapshot`, `get_wc_odds_snapshot`.

- **Usable now (verify shapes against current data):** fixtures, bracket, standings, team_by_slug,
  team_history, player_full_profile, player_history.
- **Need extending:** `get_wc_player_full_profile` / `get_wc_player_history` likely predate
  `wc_player_honours` (trophy cabinet) and the derived `wc_player_history` — extend to include them.
  **No RPC yet for the legend trophy cabinet.**
- **Post-kickoff (live, data not populated yet):** match_shots / heatmap / pass_network /
  live_snapshot / odds_snapshot — these need the BSD/WhoScored events ingestion (not built).

**Decision (user):** finalize/extend the RPCs **once the frontend pages are designed** and we know
exactly what each page needs — build the API to fit the UI, not the other way round. The frontend
can read tables directly via the anon key in the meantime to prototype.

## 6. Gotchas / important rules

- **Finals only:** `wc_players` holds the 26-man squads; cut players are soft-deleted →
  **always filter `deleted_at IS NULL`**.
- **Legend-only tables:** `wc_player_history` + `wc_player_honours` only have rows for the 48
  `is_legend` players. Non-legends → no journey/cabinet (that's expected, not a bug).
- **Knockout teams are TBD:** until groups finish, `home_team_id`/`away_team_id` are NULL — render
  `home_slot_label`/`away_slot_label`. The 3rd-place match takes SF losers via "Loser Match 101/102".
- **Graceful degradation:** NULLs are genuine (minor-nation players with no WhoScored form, no photo,
  no exact DOB). Render empty states, never broken UI.
- **Trophy counts are correct** (sourced from Transfermarkt, not TheSportsDB which had errors).
  Don't show a single "total trophies" headline that won't match other sites — show per-trophy + counts.
- **Standings are zeros pre-tournament** — that's correct; they go live once results are ingested.

## 7. Status / branches

All WC backend work is in **merged PRs** (#52 schema/RPCs, #53 scrapers, #54 resolver, #55
TheSportsDB photos, #56 legends/historic/trophies) + **PR #57 fixtures/standings** (open/merging).
Backend roadmap remaining: **RPC layer** (this, decided with the frontend) + post-kickoff live
results ingestion. **Next focus = the frontend** (this doc).

One open data flag: **Roberto Fernández (Paraguay)** canonical row may be the wrong namesake
(DOB 1988 vs the real 2026 CB born 2000) — a spawned task tracks it; don't be surprised if his
bio/photo look off.

## 8. Per-match maps / live data — UI now, data post-kickoff (NOT built yet)

The **event-level / live layer is not built** — all of these raw tables are currently **empty**:
`wc_raw_whoscored_events_players`, `wc_raw_whoscored_lineups`, `wc_raw_whoscored_matches`,
`wc_raw_bsd_matches`, `wc_raw_bsd_shots`, `wc_raw_bsd_player_stats`, `wc_live_snapshots`,
`wc_odds_snapshots`.

This means the per-match visualisations — **pass map, shot map, heat map, defensive-actions map,
pass network, live score/momentum, odds** — have **no data yet**. They are gated on the tournament
starting (~June 11): the matches must be played AND the providers must expose the WC 2026 feeds
(WhoScored `stageId` + national-team IDs; BSD per-match `event_id`s), which don't exist
pre-kickoff. Two scrapers (WhoScored *events* + BSD) + a live relay are the remaining **post-kickoff**
backend chore.

**For the frontend:** build these map/live views now, but design them with graceful
**"match not played yet / data coming"** empty states. The RPCs exist
(`get_wc_match_shots`/`_heatmap`/`_pass_network`/`_full`, `get_wc_live_snapshot`,
`get_wc_odds_snapshot`) and will return data automatically once the post-kickoff scrapers run.
**Everything else in this doc (squads, teams, history, legends, trophies, fixtures, bracket,
standings) is data-ready today.**
