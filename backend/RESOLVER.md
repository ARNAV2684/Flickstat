# Resolver — Architecture, Issues & Lessons Learned

> Complete documentation of the entity resolution system.
> Read this before modifying `resolver/resolver.py` or `utils/helpers.py`.

---

## How It Works

The resolver maps players from 3 providers (Transfermarkt, WhoScored, Understat) into a single canonical `players` table using `player_external_ids` as the bridge and `player_aliases` to store alternate name forms.

### Three Phases (run in order)

| Phase | Source | Action | Key Fields |
|-------|--------|--------|------------|
| **4a** | Transfermarkt (master) | Create canonical players | name, DOB, nationality, position, height |
| **4b** | WhoScored | Match to existing canonical | name_ws, full_name_ws, DOB, team |
| **4c** | Understat | Match to existing canonical | name_us, team (NO DOB available) |

### Matching Pipeline (`find_match`)

Each provider player goes through these steps in order, stopping at first match:

| Step | Method | Confidence | When It Works |
|------|--------|------------|---------------|
| 1 | Exact name + exact DOB | 99% | Most players — name normalizes same across providers |
| 2 | Alias table lookup | 100% | Pre-seeded aliases for nicknames (Savinho↔Sávio) |
| 3 | Exact name (single match) | 95% | Unique name, no DOB needed |
| 4 | Exact name + DOB disambig | 95% | Multiple "Gabriel" — DOB picks the right one |
| 5 | Token subset + DOB/team | 90% | "Bruno Fernandes" ⊂ "Bruno Miguel Borges Fernandes" |
| 6 | Fuzzy (token_sort_ratio) + DOB | 85%+ | Word order differences ("Son Heung-min" vs "Heung-Min Son") |
| 7 | Fuzzy (token_sort_ratio) + team | 85%+ | Last resort for Understat (no DOB) |

---

## Issues Encountered & How They Were Solved

### Issue 1: `normalize_name()` — Hyphens stripped without space
- **Symptom:** "Bynoe-Gittens" → "bynoegittens" instead of "bynoe gittens"
- **Root cause:** `re.sub(r"[^a-z0-9\s]", "", text)` removes hyphens with no replacement
- **Impact:** Cross-provider matching broken for ALL hyphenated names (~40+ EPL players)
- **Fix:** Added `text = text.replace("-", " ")` BEFORE the regex in `utils/helpers.py`
- **Lesson:** Always test normalization with hyphens, not just accents

### Issue 2: `normalize_name()` — NFKD doesn't decompose ø, ß, ı
- **Symptom:** "Ødegaard" → "degaard", "Groß" → "gro", "Bayındır" → "bayndr"
- **Root cause:** Unicode NFKD decomposition doesn't handle these 3 characters
- **Impact:** ~12 EPL players with Scandinavian/German/Turkish names
- **Fix:** Explicit character replacements BEFORE NFKD:
  ```python
  text = text.replace("ø", "o").replace("Ø", "o")   # Scandinavian
  text = text.replace("ß", "ss")                     # German sharp-s
  text = text.replace("ı", "i")                      # Turkish dotless-i
  ```
- **Lesson:** Never assume NFKD handles all diacritics. Test with real player names from each nationality.

### Issue 3: WhoScored `full_name_ws` bug — 24 false "new" players
- **Symptom:** Phase 4b created 82 new canonical players instead of ~58. Bruno Fernandes, Casemiro, Gabriel Jesus etc. appeared as "new" despite existing in TM.
- **Root cause:** Code used `name = ws.get("full_name_ws") or ws["name_ws"]`. WhoScored stores formal legal names in `full_name_ws`:
  ```
  name_ws = "Bruno Fernandes"        full_name_ws = "Bruno Miguel Borges Fernandes"
  name_ws = "Casemiro"               full_name_ws = "Carlos Henrique Casimiro"
  name_ws = "Gabriel Jesus"          full_name_ws = "Gabriel Fernando de Jesus"
  name_ws = "Savinho"                full_name_ws = "Sávio Moreira de Oliveira"
  ```
  The long formal name doesn't match TM's shorter name, so the player falls through all matching steps.
- **Fix:** Try `name_ws` first for matching, `full_name_ws` only as fallback. Store `full_name_ws` as alias.
- **Cleanup:** Ran `cleanup_ws_dupes.py` using DOB + token subset matching to merge 21 duplicates.
- **Lesson:** When a provider has multiple name fields, ALWAYS try the shorter/common name first.

### Issue 4: Extra surname — Fuzzy score too low
- **Symptom:** "Amad Diallo" vs "Amad Diallo Traore" scores ~75% fuzzy — below 85% threshold
- **Root cause:** `token_sort_ratio` penalizes missing tokens. Extra surname adds enough tokens to push below threshold.
- **Impact:** ~10 players where Understat stores longer names than Transfermarkt
- **Fix:** Added token subset matching (Step 5): if all tokens of the shorter name exist in the longer name, it's a match (confirmed by DOB or team).
- **Real cases:**
  ```
  Amad Diallo          ↔ Amad Diallo Traore
  Ezri Konsa           ↔ Ezri Konsa Ngoyo
  Arnaud Kalimuendo    ↔ Arnaud Kalimuendo Muinga
  Benoît Badiashile    ↔ Benoit Badiashile Mukinayi
  ```
- **Lesson:** Substring/token containment catches what fuzzy matching misses for name length differences.

### Issue 5: Nickname players — Impossible to auto-match
- **Symptom:** These players CANNOT be resolved by any automated matching:
  ```
  TM: "Savinho"         ↔ WS full_name: "Sávio Moreira de Oliveira"    (totally different root)
  TM: "Casemiro"        ↔ WS full_name: "Carlos Henrique Casimiro"     (nickname vs legal)
  TM: "Lucas Paquetá"   ↔ WS full_name: "Lucas Tolentino Coelho de Lima" (nickname)
  TM: "Beto"            ↔ WS full_name: "Norberto Bercique Gomes Betuncal"
  TM: "Luis Guilherme"  ↔ WS full_name: "Luis Guilherme Lira dos Santos"
  ```
- **Root cause:** No string similarity between "Savinho" and "Sávio". No token overlap between "Casemiro" and "Carlos Henrique Casimiro".
- **Fix:** Manual aliases in `player_aliases` table. These MUST be pre-seeded before running the resolver.
- **Lesson:** Budget 5-10 manual alias additions per provider. This is irreducible — no algorithm can match "Beto" to "Norberto Bercique Gomes Betuncal".

### Issue 6: Understat multi-team field
- **Symptom:** `team_name_us` can contain comma-separated teams: "Arsenal,Crystal Palace"
- **Root cause:** Understat stores all teams a player appeared for in the season
- **Fix:** `get_us_primary_team()` takes the first team only
- **Lesson:** Always check if provider fields can contain multiple values.

### Issue 7: Understat duplicate canonical entries — 19 extra
- **Symptom:** Phase 4c created 27 new canonical players, but 19 were duplicates of existing TM players
- **Root cause:** Similar to Issue 4 — US stores longer names. Without DOB (Understat has none), the resolver can't confirm substring matches and creates new entries.
- **Fix:** Manual dedup — queried for US-only canonical players, found matching TM entries by name similarity, merged external_ids and deleted orphans.
- **Lesson:** Understat is the hardest provider to match (no DOB). Pre-seed aliases for known nickname cases before running Phase 4c.

### Issue 8: False positive fuzzy matches
- **Symptom:** "Hamed Traoré" matched to "Adama Traoré" (75% fuzzy) — different people
- **Root cause:** Same surname, similar token_sort_ratio
- **Why it didn't cause damage:** 75% is below the 85% threshold, so no false match occurred. But it was close.
- **Other close calls:**
  ```
  "Jenson Seelt" vs "Jason Steele" → 75% (different people!)
  "Valentín Castellanos" vs "Taty Castellanos" → 78% (SAME person, different name)
  ```
- **Lesson:** The 85% threshold is well-calibrated. Don't lower it. For players like Valentín/Taty Castellanos, use aliases.

---

## What Needs Manual Attention

### Before Each Resolver Run
1. **Check `player_aliases`** — Ensure nickname mappings exist for known cases
2. **Check `TM_CLUB_TO_TEAM`** — Update if new season brings promoted/relegated teams
3. **Check `TEAM_ALIASES`** — Add any new team name variants

### After Each Resolver Run
1. **Review "NEW" players** — Are they genuinely new or failed matches?
2. **Run `--stats`** — Check 3-way coverage. Target: 90%+ of TM players have all 3 providers
3. **Spot-check mononyms** — "Gabriel", "Ederson", "Joelinton" etc. — verify they didn't collide

### Known Manual Aliases Required (EPL 2025/26)
These can never be auto-resolved. Add to `player_aliases` before running:

| Canonical (TM) | Alias | Source |
|----------------|-------|--------|
| Savinho | Sávio Moreira de Oliveira | whoscored_full_name |
| Casemiro | Carlos Henrique Casimiro | whoscored_full_name |
| Lucas Paquetá | Lucas Tolentino Coelho de Lima | whoscored_full_name |
| Beto | Norberto Bercique Gomes Betuncal | whoscored_full_name |
| Toti Gomes | Tote António Gomes | whoscored_full_name |
| Luis Guilherme | Luis Guilherme Lira dos Santos | whoscored_full_name |
| Taty Castellanos | Valentín Castellanos | whoscored |

---

## Scaling Notes (for larger datasets)

### Current Performance
- ~590 canonical players, ~1550 external IDs, ~80 aliases
- Full run: ~30 seconds (network-bound — Supabase API calls)
- Matching engine: O(N²) for each provider player × canonical players

### When Dataset Grows
- **1000+ canonical players:** Still fine. In-memory matching is fast.
- **5000+ canonical players:** Consider indexing `normalized_name` in a dict for O(1) exact lookups instead of list scan. Fuzzy step will become the bottleneck.
- **Multi-league (5+ leagues):** `TM_CLUB_TO_TEAM` and `TEAM_ALIASES` need expansion. Consider loading from a DB table instead of hardcoding.
- **Batch inserts:** Current code does 1 insert per player. For 5000+ players, batch upserts in chunks of 500 (same pattern as scrapers).

### Idempotency
The resolver is fully idempotent:
- Checks `(provider, external_id)` in `player_external_ids` before any insert
- Re-running after a partial failure is safe — skips already-mapped players
- Re-running after a full success is safe — skips everything (0 created, 0 matched)

---

## Commands

```bash
python -m resolver.resolver              # Full run (all 3 phases)
python -m resolver.resolver --phase 4a   # TM only
python -m resolver.resolver --phase 4b   # WS only
python -m resolver.resolver --phase 4c   # US only
python -m resolver.resolver --stats      # Print current state (no changes)
```

## File Structure

```
resolver/
├── resolver.py              # Main resolver (3 phases + matching engine)
├── cleanup_ws_dupes.py      # One-time fix for full_name_ws bug (can delete after use)
└── ...
```

## Test Coverage

`tests/test_resolver.py` — 31 tests across 15 categories:
1. Hyphen handling (double-barrel, east Asian, cross-provider)
2. Scandinavian ø/Ø
3. German ß
4. Turkish dotless-ı
5. Apostrophes
6. Standard accent decomposition
7. Mononyms (collision, Savinho/Sávio)
8. Extra surname (substring containment)
9. Different first names across providers
10. Dutch/Portuguese particle names (van, de, da)
11. Multi-word / 3+ token names
12. Fuzzy matching (valid pairs + false match rejection)
13. Team name normalization
14. Alias creation logic
15. Idempotency (skip logic)
