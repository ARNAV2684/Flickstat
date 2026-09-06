# FPL API Reference

Documentation of the publicly available Fantasy Premier League (FPL) API endpoints, based on Oliver Looney's ["FPL APIs Explained"](https://www.oliverlooney.com/blogs/FPL-APIs-Explained).

**Base URL:** `https://fantasy.premierleague.com/api/`

> ⚠️ **CORS note:** These APIs have a CORS policy and **cannot be called directly from a front-end browser client**. Call them from a backend/server.

---

## The IDs

| ID | Meaning |
|----|---------|
| `manager_id` | The id of a fantasy team's manager (a real FPL user). Also called `entry` in some routes. |
| `league_id` | The id of a league (mini league, head-to-head, or public classic league). |
| `element_id` | The id of a football player in the Premier League. |
| `event_id` | The gameweek number (1–38). |

**Example manager_id used below:** `6814650`

To find your own `manager_id`: log in to fantasy.premierleague.com, click the **Points** tab — it's in the URL.
To find a `league_id`: log in, open **Leagues & Cups**, click a league — it's in the URL.

---

## Authentication (cookie) endpoints

Three endpoints require a logged-in session cookie. To get it:

1. Log in to `https://fantasy.premierleague.com/`.
2. Open DevTools → **Network** tab.
3. Find the request to `me/`, look at its request **Cookie** header, and copy the full value.
4. Send that value as a `cookie` header on the request.

For every cookie endpoint below, replace `PASTE_YOUR_COOKIE_HERE` in the curl with the copied value.

---

## Endpoints

### Endpoints requiring NO ID and NO cookie

| # | Name | URL |
|---|------|-----|
| 1 | General Information | `https://fantasy.premierleague.com/api/bootstrap-static/` |
| 2 | Fixtures | `https://fantasy.premierleague.com/api/fixtures/` |
| 14 | Event Status | `https://fantasy.premierleague.com/api/event-status/` |
| 16 | Set Piece Taker Notes | `https://fantasy.premierleague.com/api/team/set-piece-notes/` |
| 17 | Manager Data (`me/`) | `https://fantasy.premierleague.com/api/me/` — **cookie required** |
| 19 | Most Valuable Teams | `https://fantasy.premierleague.com/api/stats/most-valuable-teams/` |
| 20 | Best Leagues | `https://fantasy.premierleague.com/api/stats/most-valuable-teams/` |

---

### 1 — General Information
- **Endpoint:** `bootstrap-static/`
- **URL:** `https://fantasy.premierleague.com/api/bootstrap-static/`
- **Requires:** nothing
- **Cookie:** No
- **Returns:** Summary of previous gameweeks, FPL phases, teams, players, and game settings.

### 2 — Fixtures
- **Endpoint:** `fixtures/`
- **URL:** `https://fantasy.premierleague.com/api/fixtures/`
- **Requires:** nothing
- **Cookie:** No
- **Returns:** Array of fixture objects. Future fixtures return a summary (teams, kickoff, difficulty); past fixtures also include stats.

### 3 — Fixtures by Gameweek
- **Endpoint:** `fixtures/?event={event_id}`
- **URL (event 1):** `https://fantasy.premierleague.com/api/fixtures/?event=1`
- **Requires:** `event_id`
- **Cookie:** No
- **Returns:** Fixtures for a specific gameweek.

### 4 — Detailed Data on a Football Player
- **Endpoint:** `element-summary/{element_id}/`
- **URL (element 1):** `https://fantasy.premierleague.com/api/element-summary/1/`
- **Requires:** `element_id`
- **Cookie:** No
- **Returns:** A player's current-season fixtures and a summary of past seasons.

### 5 — Data on a given Gameweek (Live)
- **Endpoint:** `event/{event_id}/live/`
- **URL (event 1):** `https://fantasy.premierleague.com/api/event/1/live/`
- **Requires:** `event_id`
- **Cookie:** No
- **Returns:** Stats on every FPL player for the specified gameweek.

### 6 — Manager Summary
- **Endpoint:** `entry/{manager_id}/`
- **URL:** `https://fantasy.premierleague.com/api/entry/6814650/`
- **Requires:** `manager_id`
- **Cookie:** No
- **Returns:** A summary of a given manager's data.

### 7 — Manager's History
- **Endpoint:** `entry/{manager_id}/history/`
- **URL:** `https://fantasy.premierleague.com/api/entry/6814650/history/`
- **Requires:** `manager_id`
- **Cookie:** No
- **Returns:** Manager's history — `current` (per-gameweek stats), `past` (previous seasons), and `chips` (which chips used and when).

### 8 — Manager's Transfers
- **Endpoint:** `entry/{manager_id}/transfers/`
- **URL:** `https://fantasy.premierleague.com/api/entry/6814650/transfers/`
- **Requires:** `manager_id`
- **Cookie:** No
- **Returns:** All of a given manager's transfers this season.

### 9 — Manager's Transfers in current Gameweek 🔒
- **Endpoint:** `entry/{manager_id}/transfers-latest/`
- **URL:** `https://fantasy.premierleague.com/api/entry/6814650/transfers-latest/`
- **Requires:** `manager_id`
- **Cookie:** **Yes — authentication required**
- **Returns:** Manager's transfers for the most recently completed gameweek (not ongoing live-gameweek transfers).
- **curl:**
```bash
curl 'https://fantasy.premierleague.com/api/entry/6814650/transfers-latest/' \
  -H 'cookie: PASTE_YOUR_COOKIE_HERE'
```

### 10 — Classic League Standings
- **Endpoint:** `leagues-classic/{league_id}/standings/`
- **URL (league 314):** `https://fantasy.premierleague.com/api/leagues-classic/314/standings/`
- **Requires:** `league_id`
- **Cookie:** No
- **Optional query params:** `page_new_entries`, `page_standings`, `phase`
- **Returns:** Standings of a classic league.

### 11 — Head-to-Head League Standings
- **Endpoint:** `leagues-h2h-matches/league/{league_id}/`
- **URL (league 3514975, page 1):** `https://fantasy.premierleague.com/api/leagues-h2h-matches/league/3514975/?page=1`
- **Requires:** `league_id`
- **Cookie:** No
- **Optional query params:** `page`
- **Returns:** Head-to-head league matches/standings.

### 12 — Manager's Team (current) 🔒
- **Endpoint:** `my-team/{manager_id}/`
- **URL:** `https://fantasy.premierleague.com/api/my-team/6814650/`
- **Requires:** `manager_id` (**must match the authenticated account**)
- **Cookie:** **Yes — authentication required**
- **Returns:** The manager's current team, chips used and when, and latest-gameweek transfers.
- **curl:**
```bash
curl 'https://fantasy.premierleague.com/api/my-team/6814650/' \
  -H 'cookie: PASTE_YOUR_COOKIE_HERE'
```

### 13 — Manager's Team on a given Gameweek
- **Endpoint:** `entry/{manager_id}/event/{event_id}/picks/`
- **URL (gameweek 1):** `https://fantasy.premierleague.com/api/entry/6814650/event/1/picks/`
- **Requires:** `manager_id` **and** `event_id`
- **Cookie:** No
- **Returns:** The manager's data and chosen players for the given gameweek.

### 14 — Event Status
- **Endpoint:** `event-status/`
- **URL:** `https://fantasy.premierleague.com/api/event-status/`
- **Requires:** nothing
- **Cookie:** No
- **Returns:** Status of bonus-point addition and league updates for the current gameweek.

### 15 — Dream Team
- **Endpoint:** `dream-team/{event_id}/`
- **URL (event 1):** `https://fantasy.premierleague.com/api/dream-team/1/`
- **Requires:** `event_id`
- **Cookie:** No
- **Returns:** The dream team of the given gameweek.

### 16 — Set Piece Taker Notes
- **Endpoint:** `team/set-piece-notes/`
- **URL:** `https://fantasy.premierleague.com/api/team/set-piece-notes/`
- **Requires:** nothing
- **Cookie:** No
- **Returns:** Set-piece taker notes for each team.

### 17 — Manager Data (`me/`) 🔒
- **Endpoint:** `me/`
- **URL:** `https://fantasy.premierleague.com/api/me/`
- **Requires:** nothing (identity comes from the cookie)
- **Cookie:** **Yes — authentication required**
- **Returns:** Data on the authenticated manager.
- **curl:**
```bash
curl 'https://fantasy.premierleague.com/api/me/' \
  -H 'cookie: PASTE_YOUR_COOKIE_HERE'
```

### 18 — League Cup Status
- **Endpoint:** `league/{league_id}/cup-status/`
- **URL (league 314):** `https://fantasy.premierleague.com/api/league/314/cup-status/`
- **Requires:** `league_id`
- **Cookie:** No
- **Returns:** Cup status for a given league.

### 19 — Most Valuable Teams
- **Endpoint:** `stats/most-valuable-teams/`
- **URL:** `https://fantasy.premierleague.com/api/stats/most-valuable-teams/`
- **Requires:** nothing
- **Cookie:** No
- **Returns:** Top 5 most valuable teams.

### 20 — Best Leagues
- **Endpoint:** `stats/most-valuable-teams/` *(same path documented in the source; likely a typo in the original blog)*
- **URL:** `https://fantasy.premierleague.com/api/stats/most-valuable-teams/`
- **Requires:** nothing
- **Cookie:** No
- **Returns:** Best leagues, ranked by average score of top 5 players in a league.

---

## Endpoints grouped by required ID

### 🟦 Require `league_id`
| # | Name | URL template |
|---|------|--------------|
| 10 | Classic League Standings | `.../leagues-classic/{league_id}/standings/` |
| 11 | Head-to-Head League Standings | `.../leagues-h2h-matches/league/{league_id}/` |
| 18 | League Cup Status | `.../league/{league_id}/cup-status/` |

### 🟩 Require `manager_id`
| # | Name | URL template | Cookie |
|---|------|--------------|--------|
| 6 | Manager Summary | `.../entry/6814650/` | No |
| 7 | Manager's History | `.../entry/6814650/history/` | No |
| 8 | Manager's Transfers | `.../entry/6814650/transfers/` | No |
| 9 | Transfers (latest GW) | `.../entry/6814650/transfers-latest/` | 🔒 Yes |
| 12 | Manager's Team (current) | `.../my-team/6814650/` | 🔒 Yes |
| 13 | Manager's Team on a Gameweek | `.../entry/6814650/event/{event_id}/picks/` | No |

### 🟨 Require `event_id`
| # | Name | URL template |
|---|------|--------------|
| 3 | Fixtures by Gameweek | `.../fixtures/?event={event_id}` |
| 5 | Gameweek Live Data | `.../event/{event_id}/live/` |
| 13 | Manager's Team on a Gameweek | `.../entry/6814650/event/{event_id}/picks/` |
| 15 | Dream Team | `.../dream-team/{event_id}/` |

### 🟥 Require `element_id`
| # | Name | URL template |
|---|------|--------------|
| 4 | Detailed Player Data | `.../element-summary/{element_id}/` |

> **Note:** Endpoint **13** (Manager's Team on a Gameweek) needs **both** `manager_id` and `event_id`, so it appears in the manager and event groups.

### ⬜ Require no ID
General Information (1), Fixtures (2), Event Status (14), Set Piece Notes (16), Manager Data `me/` (17 — cookie only), Most Valuable Teams (19), Best Leagues (20).
