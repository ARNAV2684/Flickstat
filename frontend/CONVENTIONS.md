# Lens Data Platform — Naming & URL Conventions

Reference for all naming formats, slug patterns, and data quirks that cause bugs if forgotten.

---

## 1. Player Names — Three Formats

| Format | Example | Where Used |
|---|---|---|
| `name` (display) | `Héctor Bellerín` | UI display, `players.name` |
| `normalized_name` (DB) | `hector bellerin` | `players.normalized_name`, matching, lookups |
| URL slug | `hector-bellerin` | `/player/hector-bellerin` |

**Normalization rules** (`backend/utils/helpers.py → normalize_name()`):
- Lowercase
- `ø→o`, `ß→ss`, `ı→i` (special chars NFKD can't handle)
- Unicode NFKD decomposition (strips accents: `é→e`, `ñ→n`)
- Hyphens → spaces
- Remove all non-alphanumeric except spaces
- Collapse whitespace

**Conversions**:
- `normalized_name` → URL slug: `replace(/ /g, "-")` → `"hector-bellerin"`
- URL slug → `normalized_name`: `replace(/-/g, " ")` → `"hector bellerin"` (done in RPC)
- Display → slug: use `slugify()` from `frontend/lib/utils.ts`

**Frontend utility** (`frontend/lib/utils.ts`):
```typescript
slugify(name)   // "Héctor Bellerín" → "hector-bellerin"
deslugify(slug) // "hector-bellerin" → "Hector Bellerin" (title-case, for display only)
```

---

## 2. Team Names — name ≠ normalized_name

**This is the #1 gotcha.** You CANNOT derive `normalized_name` from `name` by just lowercasing.

| `teams.name` (display) | `teams.normalized_name` (DB/slug) | URL |
|---|---|---|
| AFC Bournemouth | bournemouth | /team/bournemouth |
| Arsenal | arsenal | /team/arsenal |
| Aston Villa | aston villa | /team/aston-villa |
| Brentford FC | brentford | /team/brentford |
| Brighton & Hove Albion | brighton hove albion | /team/brighton-hove-albion |
| Burnley FC | burnley | /team/burnley |
| Chelsea FC | chelsea | /team/chelsea |
| Crystal Palace | crystal palace | /team/crystal-palace |
| Everton FC | everton | /team/everton |
| Fulham FC | fulham | /team/fulham |
| Leeds United | leeds united | /team/leeds-united |
| Liverpool FC | liverpool | /team/liverpool |
| Manchester City | manchester city | /team/manchester-city |
| Manchester United | manchester united | /team/manchester-united |
| Newcastle United | newcastle united | /team/newcastle-united |
| Nottingham Forest | nottingham forest | /team/nottingham-forest |
| Sunderland AFC | sunderland | /team/sunderland |
| Tottenham Hotspur | tottenham hotspur | /team/tottenham-hotspur |
| West Ham United | west ham united | /team/west-ham-united |
| Wolverhampton Wanderers | wolverhampton wanderers | /team/wolverhampton-wanderers |

**Key differences**: Suffixes like FC, AFC are stripped. "AFC Bournemouth" → "bournemouth". "Brighton & Hove Albion" → "brighton hove albion" (ampersand removed).

**Rule**: Always use `normalized_name` from the DB for slugs. Never try to derive it from `name`.

**Team slug conversion**: `normalized_name.replace(/ /g, "-")` → URL slug

---

## 3. URL Patterns

| Route | Slug Source | Example |
|---|---|---|
| `/player/[slug]` | `players.normalized_name` with spaces→hyphens | `/player/bukayo-saka` |
| `/team/[slug]` | `teams.normalized_name` with spaces→hyphens | `/team/aston-villa` |

**RPC lookups**:
- `get_player_by_slug(player_slug)`: does `WHERE normalized_name = REPLACE(player_slug, '-', ' ')`
- `get_team_by_slug(p_slug)`: does `WHERE normalized_name = REPLACE(p_slug, '-', ' ')`

---

## 4. Provider Name Mismatches

Each data provider uses different team names. These do NOT match `teams.name`.

| Provider | Example Name | `teams.name` |
|---|---|---|
| Transfermarkt (`team_external_ids.provider_name`) | AFC Bournemouth | AFC Bournemouth |
| WhoScored (`raw_whoscored_player_profiles.team_name_ws`) | Bournemouth | AFC Bournemouth |
| Understat | Bournemouth | AFC Bournemouth |
| TheSportsDB | AFC Bournemouth | AFC Bournemouth |

**Player-level**: `player_external_ids.provider_team_name` stores the provider's version. The resolver's `TM_CLUB_TO_TEAM` mapping (in `backend/resolver/resolver_players.py`) bridges TM club IDs to `team_external_ids.provider_name`.

---

## 5. Supabase / Postgres Gotchas

### Cannot change RPC return type
If you add/remove a column from a `RETURNS TABLE(...)` function, Postgres throws:
```
ERROR: cannot change return type of existing function
```
**Fix**: `DROP FUNCTION function_name(arg_types)` first, then `CREATE OR REPLACE`.

### Next.js caches Supabase POST requests
All Supabase RPC calls are POST requests to the same URL (`/rest/v1/rpc/...`). Next.js caches by URL only, ignoring the body. This causes **wrong data for different RPC calls**.

**Fix** (already applied in `frontend/lib/supabase/client.ts`):
```typescript
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: (url, options) => fetch(url, { ...options, cache: "no-store" }),
  },
});
```
**Never remove `cache: 'no-store'`.**

---

## 6. Formation Player Data

The `get_team_latest_formation` RPC returns players with `normalized_name` included. To build player links from formation data:

```typescript
const playerHref = p.normalized_name
  ? `/player/${p.normalized_name.replace(/ /g, "-")}`
  : null;
```

Always check for `null` — some players may not have a canonical record.

---

## 7. TypeScript Type Hierarchy (Players)

```
Player                    → base: lens_player_id, name, normalized_name, position, photos
  └─ PlayerWithStats      → adds: provider stats (_us, _ws, _tm), team_name, badge_url, colours
       └─ PlayerProfile   → adds: team_slug, nationality, height, current_international, strengths/weaknesses
```

`team_slug` is only on `PlayerProfile` (returned by `get_player_by_slug` RPC). Other player types don't have it.

---

## 8. Quick Rules

1. **Spaces in DB, hyphens in URLs** — `normalized_name` always uses spaces. URLs always use hyphens. Convert with `.replace(/ /g, "-")` or `.replace(/-/g, " ")`.

2. **Never derive team slug from team display name** — "Burnley FC" → slug is "burnley", not "burnley-fc". Always use `teams.normalized_name` or `team_slug` from the RPC.

3. **Accented characters are stripped in normalized names** — "Héctor Bellerín" → "hector bellerin". The `slugify()` utility handles this. Raw `.toLowerCase()` does NOT.

4. **RPC return type changes need DROP first** — Always `DROP FUNCTION name(args)` before recreating with new columns.

5. **`cache: 'no-store'` is load-bearing** — Removing it from the Supabase client will cause cross-request data contamination.

6. **Transfermarkt club IDs are hardcoded** — In `backend/scrapers/transfermarkt.py` as `EPL_CLUBS`. Do not scrape them dynamically (this caused a data corruption bug).

7. **Provider names vary** — WhoScored says "Bournemouth", Transfermarkt says "AFC Bournemouth". The resolver mapping handles this. Don't assume provider names match DB names.
