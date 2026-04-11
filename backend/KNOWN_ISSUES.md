# Lens Data Platform — Known Issues, Flags & Concerns
> Living document. Updated as issues are discovered during development.
> Read this before building any new script or component.

---

## FORMAT
Each entry: **Script/Component → Issue → Severity → Status**

---

## SCRIPT 1 — `scrapers/transfermarkt.py`

### ✅ CLEARED — Apostrophes in player names
- **Case:** `Nico O'Riley`, `Matt O'Riley`
- **Finding:** `inner_text()` returns apostrophes as-is from DOM. Stored correctly in `name_tm`. No issue.
- **Status:** Not a problem for scraper.

### ✅ CLEARED — Hyphens in player names (scraper layer)
- **Case:** `Jamie Bynoe-Gittens`
- **Finding:** `inner_text()` returns hyphen as-is. Stored correctly in `name_tm`. No issue at scraper level.
- **Status:** Not a problem for scraper. Resolver issue was fixed (see below).

### ✅ FIXED — `parse_dob_age()` only handles one date format
- **File:** `utils/helpers.py`
- **Root cause discovered:** TM's actual format is `"07/10/1998 (27)"` (DD/MM/YYYY), not `"Jul 13, 2007 (17)"`. Our regex missed every single player.
- **Fix:** Added DD/MM/YYYY as primary pattern; old Mon DD, YYYY kept as fallback.
- **Status:** Fixed and verified.

---

## SCRIPT 4 — `resolver/resolver.py`

### ✅ FIXED — `normalize_name()` strips hyphens without replacing with space
- **File:** `utils/helpers.py`
- **Issue:** `re.sub(r"[^a-z0-9\s]", "", text)` removed hyphens with no space replacement.
- **Fix:** Added `text = text.replace("-", " ")` before `re.sub`.
- **Status:** Fixed. All 40+ hyphenated EPL players now match correctly.

### ✅ FIXED — `normalize_name()` fails on ø, ß, ı characters
- **File:** `utils/helpers.py`
- **Issue:** NFKD decomposition doesn't handle these 3 characters. "Ødegaard" → "degaard".
- **Fix:** Explicit replacements: `ø→o`, `ß→ss`, `ı→i` before NFKD.
- **Status:** Fixed. ~12 affected players now normalize correctly.

### ✅ FIXED — WhoScored `full_name_ws` causes 24 false duplicates
- **File:** `resolver/resolver.py` Phase 4b
- **Issue:** Code used `full_name_ws` (long legal name) for matching instead of `name_ws` (common name).
- **Fix:** Now tries `name_ws` first, `full_name_ws` as fallback. Stores `full_name_ws` as alias.
- **Cleanup:** Ran `cleanup_ws_dupes.py` to merge 21 duplicates via DOB + token subset.
- **Status:** Fixed. See `RESOLVER.md` for full details.

### ✅ FIXED — Extra surname scores below fuzzy threshold
- **Issue:** "Amad Diallo" vs "Amad Diallo Traore" scores ~75% — below 85% threshold.
- **Fix:** Added token subset matching (Step 5 in pipeline) before fuzzy matching.
- **Status:** Fixed.

### ⚠️ KNOWN LIMITATION — Nickname players require manual aliases
- **Issue:** ~6 players use nicknames that no algorithm can match:
  - Savinho ↔ Sávio Moreira de Oliveira
  - Casemiro ↔ Carlos Henrique Casimiro
  - Lucas Paquetá ↔ Lucas Tolentino Coelho de Lima
  - Beto ↔ Norberto Bercique Gomes Betuncal
  - Others listed in `RESOLVER.md`
- **Workaround:** Add manual entries to `player_aliases` table.
- **Status:** Open — irreducible. Must be handled manually per season/league.

### ✅ CLEARED — Apostrophe normalization
- **Issue:** `"O'Riley"` → `"oriley"`. Tested with real WS/US data.
- **Finding:** All 3 providers store apostrophes consistently. Cross-provider match works.
- **Status:** Not a problem.

---

## GENERAL / INFRASTRUCTURE

### ℹ️ NOTE — Supabase `service_role` key is in `.env`
- Key is git-ignored via `.gitignore`. Safe.
- `.env.example` has placeholder only. Safe to commit.

### ℹ️ NOTE — Transfermarkt has Cloudflare bot protection
- Scraper uses a realistic User-Agent but no other anti-detection.
- If scraper gets blocked mid-run, re-run from last saved club (manual).
- Future improvement: add random delay variance, rotate user agents.
- **Severity:** Runtime risk, not a code bug.
- **Status:** Monitor during runs.

---

## CURRENT FOCUS
**Resolver is complete.** Moving to Script 5 — TheSportsDB enrichment (photos + metadata).

# Known Issues — Lens Data Platform

## TM-001: Transfermarkt scraper produced mismatched club_id assignments (RESOLVED)

**Date discovered:** 2026-04-06
**Status:** Fixed (data corrected + scraper updated)
**Affected tables:** `raw_transfermarkt_players`, `player_external_ids`

### What happened

The Transfermarkt scraper (`scrapers/transfermarkt.py`) scraped player squads from correct club pages but tagged them with **wrong `club_id_tm` values**. This caused 8 out of 20 Premier League clubs to have their players labelled under the wrong team in `player_external_ids.provider_team_name`.

### Which teams were affected

**2-team swap:**
- Crystal Palace (ID 405) and Aston Villa (ID 873) had their players swapped

**6-team circular rotation:**
- Newcastle (989) had Bournemouth players
- Bournemouth (931) had Fulham players
- Fulham (1148) had Brentford players
- Brentford (1132) had Burnley players
- Burnley (543) had Wolves players
- Wolves (762) had Newcastle players

The other 12 clubs (Arsenal, Brighton, Chelsea, Everton, Leeds, Liverpool, Man City, Man Utd, Nott Forest, Sunderland, Tottenham, West Ham) were unaffected.

### Root cause

The old `get_club_urls()` function scraped `td.hauptlink a` links from TM's league page. TM's page has multiple `<a>` links per table row (team name, opponent, etc.). The scraper grabbed all matching links in flat DOM order, then deduplicated by club_id using a `seen` set. For 8 clubs, whichever link the scraper hit first for a given club_id came from the wrong row context, producing a mismatched club_id-to-URL pairing.

### Why only the squad list was affected

- **Formation data** comes from `raw_whoscored_lineups` which stores team names as text directly from WhoScored match data. No TM club IDs involved.
- **Player stats and events** come from WhoScored/Understat, matched by player name/DOB. No TM club IDs involved.
- **Squad list** is the only feature that groups players by `player_external_ids.provider_team_name` where `provider = 'transfermarkt'`. That column was derived from the corrupted `club_id_tm` via the resolver's `TM_CLUB_TO_TEAM` mapping.

### How it was fixed

1. **Raw data fix:** SQL UPDATE on `raw_transfermarkt_players` swapping/rotating the 8 wrong `club_id_tm` values back to correct ones using a CASE expression.
2. **Mapping fix:** SQL UPDATE on `player_external_ids` re-deriving `provider_team_name` from the corrected `club_id_tm` values.
3. **Scraper fix:** Replaced the dynamic `get_club_urls()` function with a hardcoded `EPL_CLUBS` list. TM club IDs are permanent and never change, so hardcoding eliminates the DOM-parsing risk entirely.

### Prevention

- The scraper now uses a hardcoded club list (`EPL_CLUBS` in `transfermarkt.py`). To update for a new season, manually add/remove promoted/relegated clubs and verify their club_id on transfermarkt.com.
- Future improvement: add a post-scrape validation step that cross-checks 2-3 players per club against WhoScored team data before committing to the database.

---

## CACHE-001: Next.js fetch caching caused wrong team data on frontend (RESOLVED)

**Date discovered:** 2026-04-06
**Status:** Fixed
**Affected file:** `frontend/lib/supabase/client.ts`

### What happened

Next.js aggressively caches `fetch()` requests by default. The Supabase JS client uses `fetch` under the hood. All RPC calls to `get_team_squad` and `get_team_latest_formation` go to the same URL as POST requests with different bodies. Next.js cached by URL only, ignoring the POST body — so the first team page rendered would cache its response, and all subsequent team pages would receive that same cached response.

### How it was fixed

Added `cache: 'no-store'` to the global fetch options in the Supabase client:

```typescript
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: (url, options) => fetch(url, { ...options, cache: "no-store" }),
  },
});
```

This forces every Supabase call to be fresh. The page-level `revalidate = 3600` still handles full-page caching correctly (keyed by slug).
