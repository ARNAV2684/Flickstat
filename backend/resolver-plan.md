# Resolver (Script 4) — Implementation Plan

## Goal
Resolve player identities across 3 providers (TM, WS, US) into canonical `players` table + mapping tables (`player_external_ids`, `player_aliases`).

## Data Available Per Provider

| Field | TM (master) | WS | US |
|-------|:-----------:|:--:|:--:|
| Name | `name_tm` | `name_ws` + `full_name_ws` | `name_us` |
| DOB | `dob_tm` ✅ | `dob_ws` ✅ | ❌ None |
| Team | `club_id_tm` (ID only) | `team_name_ws` | `team_name_us` |
| Position | `position_tm` | `positions_ws` | `position_us` |
| Nationality | `citizenship_tm` | `nationality_ws` | ❌ None |
| Height | `height_tm` | `height_ws` | ❌ None |

## Pre-Requisite Fix

**MUST fix `normalize_name()` in `utils/helpers.py` before anything:**
```python
text = text.replace("-", " ")  # BEFORE the re.sub line
```
Without this, "Bynoe-Gittens" → "bynoegittens" instead of "bynoe gittens" — breaks cross-provider exact matching.

## Three Phases

### Phase 4a: Transfermarkt → Create Canonical Players (Master)

**Input:** `SELECT * FROM raw_transfermarkt_players` (~530 rows)
**Output:** Insert into `players` + `player_external_ids` (provider='transfermarkt')

**Logic (per TM player):**
1. Check if `(provider='transfermarkt', external_id=player_id_tm)` already exists in `player_external_ids` → skip
2. `normalize_name(name_tm)` → `normalized_name`
3. `split_name(name_tm)` → `first_name`, `last_name`
4. INSERT into `players`: name, normalized_name, first_name, last_name, date_of_birth=dob_tm, nationality=citizenship_tm, position=position_tm, height=height_tm, current_international=current_international_tm
5. INSERT into `player_external_ids`: lens_player_id, provider='transfermarkt', external_id=player_id_tm, provider_player_name=name_tm

**Edge Cases:**
- Duplicate normalized names (e.g. two "Gabriel" players) → each gets their own canonical entry, DOB differentiates later
- NULL dob_tm → still create canonical, just leave date_of_birth NULL

---

### Phase 4b: WhoScored → Match to Existing Canonical

**Input:** `SELECT player_id_ws, name_ws, full_name_ws, dob_ws, team_name_ws, nationality_ws, positions_ws, height_ws FROM raw_whoscored_player_profiles` (~521 rows)
**Output:** Insert into `player_external_ids` (provider='whoscored') + optionally `player_aliases`

**Matching Pipeline (per WS player, stops at first match):**

| Step | Method | Fields Used | Confidence |
|------|--------|-------------|------------|
| 1 | **Already mapped** | `player_external_ids` lookup | 100% |
| 2 | **Exact name + exact DOB** | `normalized_name` + `dob_ws = date_of_birth` | 99% |
| 3 | **Exact name only** | `normalized_name` match (single result) | 95% |
| 4 | **DOB + last_name match** | `dob_ws = date_of_birth` + `last_name` starts with WS last name | 90% |
| 5 | **Fuzzy name + DOB** | `rapidfuzz > 0.85` on name + `dob_ws = date_of_birth` | 85% |
| 6 | **Fuzzy name + team** | `rapidfuzz > 0.85` on name + team name similarity | 75% |
| 7 | **Unmatched** | Log for manual review | — |

**Key Details:**
- Step 2 is the golden path — DOB is the strongest signal
- Step 3 only accepts if exactly 1 canonical player matches (avoids "Gabriel" collision)
- Step 5/6: use `rapidfuzz.fuzz.token_sort_ratio` (handles word order: "Son Heung-min" vs "Heung-min Son")
- `full_name_ws` tried first if not NULL, then `name_ws` as fallback
- On match: also add `name_ws` as alias in `player_aliases` if different from canonical name

**Edge Cases:**
- Multiple canonical players with same normalized name → require DOB match to disambiguate
- WS player not in TM (youth/loan?) → create NEW canonical player (rare, log warning)
- Mononyms ("Gabriel", "Joelinton") → exact match risky; require DOB confirmation

---

### Phase 4c: Understat → Match to Existing Canonical

**Input:** `SELECT player_id_us, name_us, team_name_us, position_us FROM raw_understat_player_profiles` (~500+ rows)
**Output:** Insert into `player_external_ids` (provider='understat') + optionally `player_aliases`

**Matching Pipeline (per US player):**

| Step | Method | Fields Used | Confidence |
|------|--------|-------------|------------|
| 1 | **Already mapped** | `player_external_ids` lookup | 100% |
| 2 | **Exact name** | `normalized_name` match (single result) | 95% |
| 3 | **Exact name + team filter** | Multiple name matches → filter by team | 90% |
| 4 | **Fuzzy name + team** | `rapidfuzz > 0.85` + team similarity | 80% |
| 5 | **Unmatched** | Log for manual review | — |

**Key Challenge:** NO DOB available from Understat. Team name is our strongest disambiguator.

**Team Name Normalization:** Different providers use different names:
```
TM club_id_tm (numeric)  |  WS team_name_ws     |  US team_name_us
"281" (Man City)          |  "Manchester City"   |  "Manchester City"
"985" (Man Utd)           |  "Manchester United" |  "Manchester United"
```
TM uses club IDs not names → we must build a TM club_id → team_name lookup (hardcode for EPL 20 teams).

**Edge Cases:**
- "Gabriel" on Understat → multiple canonical "Gabriel" → use team_name_us to pick correct one
- Players who changed teams mid-season → team mismatch possible; fuzzy name match becomes primary
- Understat names with special chars ("Ødegaard" vs "Odegaard") → normalize_name handles

---

## Team Name Mapping (Hardcoded for EPL)

```python
TM_CLUB_ID_TO_NAME = {
    "281": "Manchester City", "985": "Manchester United", "631": "Chelsea",
    "148": "Tottenham", "11": "Arsenal", "31": "Liverpool",
    "762": "Wolves", "873": "Aston Villa", "1132": "Brentford",
    "1237": "Brighton", "405": "Crystal Palace", "29": "Everton",
    "931": "Bournemouth", "703": "Nottingham Forest", "1148": "Fulham",
    "379": "West Ham", "762": "Newcastle", "1003": "Burnley",
    "399": "Leeds United", "183": "Sunderland",
}
```
*(Need to verify/complete during implementation)*

---

## Output Summary

After resolver runs:
- `players` table: ~530 canonical rows (1 per real human)
- `player_external_ids`: ~1550 rows (530 TM + 521 WS + 500 US)
- `player_aliases`: ~100-200 rows (name variants discovered during matching)

## Unmatched Players Report

Print summary at end:
```
=== UNMATCHED REPORT ===
WhoScored unmatched: 12
  - "Player X" (WS ID: 123, team: Arsenal)
  - ...
Understat unmatched: 8
  - "Player Y" (US ID: 456, team: Man City)
  - ...
```
These get manually reviewed and either:
1. Added as new canonical players
2. Fixed via alias additions

---

## Validation Checklist

- [ ] All 530 TM players create canonical entries
- [ ] 95%+ WS players match (expect <25 unmatched)
- [ ] 90%+ US players match (expect <50 unmatched)
- [ ] No duplicate canonical entries for same real person
- [ ] "Son Heung-min" matches across all 3 providers
- [ ] "Gabriel Magalhães" doesn't collide with "Gabriel Jesus"
- [ ] Hyphenated names ("Bynoe-Gittens") match cross-provider
- [ ] Mononyms ("Joelinton", "Ederson") match correctly
- [ ] Re-running resolver is idempotent (no duplicates)

## Test Cases to Write (`tests/test_resolver.py`)

```python
# 1. normalize_name with hyphens (post-fix)
assert normalize_name("Jamie Bynoe-Gittens") == "jamie bynoe gittens"

# 2. normalize_name with apostrophes
assert normalize_name("Matt O'Riley") == "matt oriley"

# 3. normalize_name with accents
assert normalize_name("Martin Ødegaard") == "martin odegaard"

# 4. Exact match by name + DOB
# 5. Fuzzy match (token_sort_ratio > 0.85)
# 6. Mononym disambiguation (Gabriel × 2 with different DOB)
# 7. Team-based disambiguation (no DOB available)
# 8. Idempotency (run twice → same result count)
# 9. Alias creation (WS name != TM name)
# 10. Already-mapped skip
```

## Action Items

- [ ] Fix `normalize_name()` hyphen bug in `utils/helpers.py`
- [ ] Update test for normalize_name in `tests/test_helpers.py`
- [ ] Build TM club_id → team_name mapping
- [ ] Implement Phase 4a (TM → canonical)
- [ ] Implement Phase 4b (WS → match)
- [ ] Implement Phase 4c (US → match)
- [ ] Write `tests/test_resolver.py`
- [ ] Run resolver end-to-end
- [ ] Review unmatched report and add aliases
- [ ] Re-run resolver with aliases → verify 98%+ match rate
