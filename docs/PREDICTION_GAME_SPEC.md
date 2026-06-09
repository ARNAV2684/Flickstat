# FlickStat — Prediction Game ("Pre-Match") Spec

**Date:** June 9, 2026
**Status:** Spec — for review, then sprint planning
**Repo:** github.com/ARNAV2684/Flickstat (private)
**Branch:** `azeem/prediction-game-spec`
**Stack:** Next.js 16 (App Router) · Supabase (Postgres + Auth) · Vercel

---

## 1. The Idea in One Line

> Fantasy football rewards lucky team-pickers. FlickStat rewards people who actually understand the game.

Before a match kicks off, a user **predicts what the game will look like** — not the scoreline, but the *shape*: where shots come from, who controls territory, which passing links dominate, possession split. They draw/fill their prediction using the **exact same viz components** the match page already uses to show results. After the match, our events data lands, we overlay their guess on reality, score each dimension, and rank everyone on a global leaderboard. Their profile becomes a tactical CV: accuracy %, badges, streaks, specialist titles.

**The moat is the idea, not the tech.** No AI, no computer vision, no new data source. The post-match data pipeline already exists (it powers every viz on the match page). This feature is: auth + a fill-in mode on existing components + a scoring function + a leaderboard.

---

## 2. Design Principles (non-negotiable)

1. **Predict in the same visual language you're scored in.** Every prediction reuses a real `components/match/*` viz in an "input" mode. Input format == output format == perfect overlay. That overlay is the dopamine.
2. **The stats page stays a stats page.** Predictions are opt-in via a "Play" button. We never bury the analytics under gamification — the credibility of FlickStat-as-data-product is what makes the game feel premium.
3. **Lock is enforced server-side.** Never trust the client clock. The DB rejects writes after kickoff, full stop.
4. **Every new viz is a future prediction dimension.** The product deepens every time the data team ships anything. Flywheel, not feature.
5. **Multi-dimension scoring rewards the football brain.** See the worked example in §8 — getting possession right but the tactical story wrong should *lose* to the person who read the game.

---

## 3. v1 Prediction Set

Six dimensions, all mirroring components we already have. Two open at lineup release; the rest open early. All lock at kickoff.

| # | Dimension | Reuses component | Input | Opens | Tier |
|---|-----------|------------------|-------|-------|------|
| 1 | **Shot map** | `shot-map.tsx` | Tap to place shot dots per team (optional: mark the goal location) | Early | Core |
| 2 | **Pass connections** | `match-pass-network.tsx` (Top connections view) | Pick top 2–3 passing pairs | **Lineups** | Core |
| 3 | **Attack by flanks** | `flank-attack.tsx` | Per-team Left/Centre/Right split of final-third entries (each side sums to 100%) | Early | Core |
| 4 | **Possession** | `stat-bars.tsx` | One slider between the two teams | Early | Quick pick |
| 5 | **Shots on target** ("clinical") | `stat-bars.tsx` | One slider/number per team | Early | Quick pick |
| 6 | **Formation** | `formation-display.tsx` | Pick the shape (4-3-3, 3-5-2, …) per team | **Lineups** | Quick pick |

**Banker mechanic:** the user flags **one** dimension per match as their "banker" → that dimension's score is **doubled** (FPL chip logic). Cheap to build, adds drama, creates leaderboard separation early when user counts are low.

### 3.1 Data sources & coordinate compatibility (EPL ↔ WC)

The prediction flow is **identical for EPL and WC** with exactly one provider difference, isolated to a single adapter:

- **WhoScored** powers flanks, zone/territory, possession, shots-on-target, formation, and pass connections — **same shape for EPL and WC**. These dimensions' prediction UI + scoring are already provider-agnostic.
- **Shot map differs by competition:** EPL = Understat, **WC = BSD** (`wc_raw_bsd_shots`: `pos_x`/`pos_y`, `is_home`, `goal_type`, `xg`, …).
- **Canonical space = the `shot-map.tsx` component contract**, not any provider:
  `MatchShot { x 0→1 (0.5–1.0 attacking half), y 0→1, side "h"|"a", result, xg, … }`.
  The prediction UI emits dots in **this** space (never raw provider coords); the component renders this space; the post-match overlay draws predicted + actual `MatchShot[]` together → perfect alignment.
- **The one provider-specific piece:** a **BSD→`MatchShot` adapter** (`pos_x`/`pos_y` → `x`/`y ∈ [0,1]`, `is_home` → `side`, `goal_type` → `result`) that feeds **both** the WC shot-map render and `pg_actuals`. Scoring bins in canonical space, so it's identical across competitions.
- **BSD→`MatchShot` adapter — CONFIRMED** against a real BSD shotmap (Morocco 1–1 Norway, `event_id 206693`, 22 shots). BSD shot shape: `{ pos:{x,y}, gm:{x,y,z}, home, type, sit, body, xg, min, added, player_id }` where `pos.x` = distance from the attacked goal (0 at goal, 0–100), `pos.y` = lateral (0–100, 50 = centre); both teams attack toward `x=0` (no mirroring, matching the component). Mapping:
  ```
  x      = clamp(1 - pos.x/100, 0.5, 1)   // BSD x=0 (goal) → MatchShot x=1
  y      = pos.y / 100                      // 50 → 0.5 centre
  side   = home ? "h" : "a"
  result = {goal:"Goal", save:"SavedShot", miss:"MissedShots", block:"BlockedShot"}[type]
  xg     = xg                               // null in friendlies; expected for WC
  minute = min (+ added);  situation = sit;  shot_type = body
  ```
  Stored identically in `wc_raw_bsd_shots` (`pos_x`/`pos_y`/`is_home`/`type`→`goal_type`/`situation`/`body_part`).
  **Left/right orientation — DETERMINED:** `pos.y` is true pitch-lateral, **high `y` = LEFT wing, low `y` = RIGHT wing** (attacking team), confirmed two ways: (a) known players' `average_positions` — Nusa/Bjørkan (left) `y≈74/83`, Bobb/Hakimi (right) `y≈17/21`; (b) cross-checking the BSD shot-card screenshot dots against the raw `pos` for the same 6 shots. `pos.y` is consistent with `average_positions` (reflection on `x` only — `y` is not secondarily flipped).
  ⚠️ The EPL shot map once rendered L↔R inverted because **BSD's own shot cards attack LEFT while `shot-map.tsx` attacks RIGHT**. So the render mapping must be verified, not assumed. Adapter emits `y = 1 - pos.y/100` behind a single `FLIP_Y` constant; Sprint C pins a unit test to these known shots (8′ `y=66.4` goal must sit opposite the 5′/16′/18′ `y≈29-32` cluster) **and** visually diffs our render of Morocco–Norway (event 206693) against the BSD screenshot before shipping.
  **Bonus:** `gm.y`/`gm.z`/`gml` (goal-mouth placement, e.g. "low-left") is a ready-made future "where in the net" prediction dimension.

### Explicitly OUT of v1 (with reasons)
| Item | Why not now |
|------|-------------|
| Match momentum prediction | Beautiful *output* viz, terrible *input* — minute-by-minute swing graph is fiddly to fill and unfair to score. Stays results-only. |
| Full 6-zone territorial grid | Too granular for v1; the attacking-third % captures the essence. Upgrade later. |
| Full pass network (11 dots + all links) | Heavy UI. "Top connections" gets the tactical signal at a fraction of the build. |
| Mini-leagues vs friends | Best viral loop, but needs user density to be fun. Build the global leaderboard first; add when we scale. |
| Scoreline / goalscorer | Generic fantasy-football territory. Dilutes the tactical identity. Deliberately excluded. |

---

## 4. Authentication

**Decision: Supabase Auth.** Reasoning: it's auth **+** the Postgres DB **+** the query engine in one service, it's already in the stack, free tier ~50k MAU, and **Row Level Security** is what protects lock-in integrity at the database layer.

### Login design — keep friction near zero
- **Google + Apple one-tap** and **magic link** (email → click → in). No forced password.
- **Play anonymous, sign-in at Submit (decided):** the entire `/predict` flow is interactive while signed out — fill the bars, place shots, set the banker. Sign-in is required only at **Submit**: the draft is stashed to `localStorage`, the user is sent to `/login?next=…`, and on return the draft is restored so nothing is lost (they tap Submit again to lock in). Only **saved (server) predictions** enter the leaderboard. This avoids gating the experience behind a login wall — the original reason to reconsider login-gating.

### Client
- Use `@supabase/ssr` for the App Router (server + client clients, cookie-based sessions).
- Env (already present for the public site): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Scoring/admin writes use the service key (server-only).

> Note: the Phase-1 system design parked "User accounts" at Phase 6. This feature pulls auth forward. The public stats site stays statically generated and anonymous; auth only gates the prediction/leaderboard surface.

---

## 5. Data Model

All new tables are namespaced `pg_*` (prediction-game) to keep them clearly separated from the analytics tables. Postgres / Supabase.

### 5.1 `profiles` (extends `auth.users`)
```sql
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  username      text unique,                 -- claimed handle, used in /u/[username]
  display_name  text,
  avatar_url    text,
  is_anonymous  boolean not null default false,
  created_at    timestamptz not null default now()
);
-- auto-create a profile row on signup via trigger on auth.users
```

### 5.2 `pg_match_windows` — per-match timing config
One row per World Cup match. `match_no` (the `app/worldcup/match/[match_no]` route key) is the
natural key; `wc_match_id` links to `wc_matches.lens_wc_match_id` (the real uuid PK) for integrity.
Verified at build time: all 104 matches have a populated, unique `match_no` and a `kickoff_utc`.
```sql
create table pg_match_windows (
  match_no            int primary key,                        -- route-native key (1..104)
  wc_match_id         uuid not null unique
                        references wc_matches(lens_wc_match_id) on delete cascade,
  kickoff_at          timestamptz not null,   -- the hard lock for ALL dimensions
  lineups_released_at timestamptz,            -- set when lineups drop; gates lineup dimensions
  predictions_open    boolean not null default true
);
```
Seeded (idempotent) from `wc_matches` (`match_no`, `lens_wc_match_id`, `kickoff_utc`). `pg_entries`
and `pg_actuals` reference `match_no`, so the frontend works purely in route-native terms.

### 5.3 `pg_entries` — one row per (user, match)
```sql
create table pg_entries (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  match_no          int  not null references pg_match_windows(match_no),
  banker_dimension  text,                     -- which dimension is doubled
  status            text not null default 'draft', -- draft | locked | scored
  total_score       numeric,                  -- filled by scorer
  submitted_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (user_id, match_no)
);
```

### 5.4 `pg_items` — one row per (entry, dimension)
Granular so we can compute per-dimension accuracy → specialist titles.
```sql
create table pg_items (
  id          uuid primary key default gen_random_uuid(),
  entry_id    uuid not null references pg_entries(id) on delete cascade,
  dimension   text not null,   -- 'shot_map'|'flanks'|'pass_links'|'possession'|'shots_on_target'|'formation'
  payload     jsonb not null,  -- the user's prediction, shape depends on dimension
  score       numeric,         -- 0..100, filled by scorer
  max_score   numeric,         -- 100, or 200 if banker
  unique (entry_id, dimension)
);
```

### 5.5 `pg_actuals` — real post-match values
Written by the pipeline / a service-role edge function once events data lands.
```sql
create table pg_actuals (
  match_no    int  not null references pg_match_windows(match_no),
  dimension   text not null,
  actual      jsonb not null,  -- same coordinate space as the prediction payload
  primary key (match_no, dimension)
);
```

### 5.6 Leaderboard & profile — **queries/views, not stored tables**
The leaderboard is a question we ask the data, so it's always live and correct.
```sql
create view pg_leaderboard as
select
  e.user_id,
  count(*) filter (where e.status = 'scored')        as matches_played,
  sum(e.total_score)                                  as total_points,
  avg(i.score)                                        as tactical_accuracy  -- across all items
from pg_entries e
join pg_items i on i.entry_id = e.id
where e.status = 'scored'
group by e.user_id;
```
- **Rank / percentile:** `rank() over (order by total_points desc)`.
- **Specialist title:** the dimension with the user's highest avg `pg_items.score`.
- **"Called It":** per match, the user with the max `total_score`.
- **Streaks:** window function over entries ordered by `kickoff_at`, counting consecutive matches above a threshold.

If leaderboard reads get heavy at scale, promote the view to a **materialized view** refreshed after each match's scoring run. Not needed for v1.

### 5.7 Row Level Security (the integrity layer)
```sql
-- profiles: world-readable, self-writable
alter table profiles enable row level security;
create policy "profiles readable"  on profiles for select using (true);
create policy "profiles self-write" on profiles for update using (auth.uid() = id);

-- entries: a user manages only their own, and ONLY before kickoff
alter table pg_entries enable row level security;
create policy "entries self-read" on pg_entries for select using (auth.uid() = user_id);
create policy "entries self-insert" on pg_entries for insert
  with check (
    auth.uid() = user_id
    and now() < (select kickoff_at from pg_match_windows w where w.match_no = match_no)
  );
create policy "entries self-update-before-lock" on pg_entries for update
  using (
    auth.uid() = user_id
    and status = 'draft'
    and now() < (select kickoff_at from pg_match_windows w where w.match_no = match_no)
  );
-- pg_items inherit access via entry ownership (same pattern).
-- pg_actuals / scoring writes: service role only (no public write policy).
```
Plus a **trigger** on `pg_entries` / `pg_items` that raises if `now() >= kickoff_at`, as a belt-and-braces guard alongside RLS. The client clock is irrelevant — the database decides.

---

## 6. Open / Close Window Logic

The "game" isn't one moment — it's a window that *fills up* as kickoff approaches. Two return visits per match = more engagement.

```
        days before                ~60 min before            kickoff
            │                            │                      │
   early dimensions OPEN ───────────────►│                      │
   (shot map, flanks,                    │                      │
    possession, shots OT)                │                      │
                                lineup dimensions OPEN ────────►│
                                (pass connections, formation)   │
                                                                ▼
                                                      ALL LOCK (server-side)
```

- Early dimensions: `now() < kickoff_at`.
- Lineup dimensions: `lineups_released_at is not null and now() < kickoff_at`.
- `lineups_released_at` is set by the pipeline when WC lineups drop (or manually for v1 if needed).
- Lock for everything = `kickoff_at`. Enforced by RLS + trigger (§5.7).

---

## 7. Scoring Engine

One pure function per dimension: `(payload, actual) → score in [0, 100]`. Runs server-side (Supabase edge function or a backend job) after `pg_actuals` is written, then writes `pg_items.score` and `pg_entries.total_score`. Deterministic and re-runnable.

| Dimension | Payload shape | Actual shape | Scoring |
|-----------|---------------|--------------|---------|
| **Possession** | `{home: 58}` | `{home: 55}` | `100 - |pred - actual|`, clamp ≥0. |
| **Shots on target** | `{home: 6, away: 3}` | `{home: 7, away: 2}` | per team `max(0, 100 - k·|diff|)`, avg the two (k≈12). |
| **Flanks (L/C/R split)** | `{home:{left,center,right}, away:{…}}` (each sums to 100) | actual final-third-entry split per channel | per side, sum the abs differences across L/C/R → closeness %; average the two sides. |
| **Shot map** | `{home:[{x,y}…], away:[…]}` | actual dots | Bin pitch into 12 zones → normalized count distribution per side → `100·(1 − ½·Σ|pᵢ − aᵢ|)` (total-variation similarity). Rewards the *pattern*, forgiving of pixels. |
| **Pass connections** | `{home:[["Rodri","Carvajal"],…]}` (≤3, optionally ranked) | actual top-N pairs by volume | each predicted pair in actual top-N = base points; exact-rank match = bonus. e.g. 3 pairs → 100 split as 25 correct + 8.3 rank each. |
| **Formation** | `{home:"4-3-3"}` | `{home:"4-2-3-1"}` | exact = 100; same back line (e.g. both back-4) = 50; else 0. |

**Banker:** chosen dimension's `score` is doubled into `total_score` and its `max_score = 200`. Banker affects **leaderboard points only**, *not* the tactical-accuracy % (which averages raw item scores) — so accuracy stays an honest skill signal.

**Trigger (decided): manual "release results" per match.** Scoring does not fire automatically on `pg_actuals` insert. An admin action releases + scores a match once the data is eyeballed — this protects against a bad/early data import mis-scoring everyone. Easy to automate later once the pipeline is trusted.

**Match total:** `total_score = Σ dimension scores` (banker dimension counted ×2).

---

## 8. Why Multi-Dimension Scoring Is The Moat (the demo)

Use this real game when pitching — Brighton 0–3 Manchester United (24 May 2026):

- Brighton **won** possession (51.5%), had **more** shots (13 v 11), controlled midfield…
- …and **lost 0–3**. United had **7 shots on target to 2** and were ruthless.

A naive predictor says "Brighton dominate" and is *right on possession and shots* — but the person who read that **United would be clinical** (shots on target, goals from the box) wins the match on the leaderboard. That's the entire thesis in one screenshot set: **the football brain beats the lucky guess.**

---

## 9. Profile / Accolades Layer (nearly free)

All of these are queries over `pg_entries` + `pg_items` — no separate build:

- **Tactical Accuracy %** — headline number, avg item score across all predictions.
- **Rank & percentile** — live global position ("Top 5%").
- **"Called It"** — closest predictor on a specific match, permanent badge.
- **Streaks** — N matches running above a threshold.
- **Specialist titles** — auto-assigned from the user's strongest dimension: "Shot Reader", "Flank Hawk", "Link Reader", "Press Reader". These make every profile different and cost nothing extra.

The profile becomes a football CV: *"71% tactical accuracy over 14 World Cup matches, called the Germany QF upset."*

---

## 10. Where It Slots Into The Codebase

**Reused (add an `editable`/`mode="input"` prop):**
- `frontend/components/match/shot-map.tsx`
- `frontend/components/match/match-pass-network.tsx`
- `frontend/components/match/flank-attack.tsx`
- `frontend/components/match/stat-bars.tsx`
- `frontend/components/match/formation-display.tsx`

**New routes / files:**
- `frontend/app/worldcup/match/[match_no]/predict/page.tsx` — the "game" (entered via a **Play** button on the WC match page; only shown pre-kickoff).
- `frontend/app/worldcup/leaderboard/page.tsx` — global leaderboard.
- `frontend/app/u/[username]/page.tsx` — public profile / tactical CV.
- `frontend/app/(auth)/…` — login + magic-link callback.
- `frontend/lib/queries/predictions.ts` — entry/item read+write, leaderboard, profile queries.
- `frontend/lib/supabase/` — add SSR client(s) via `@supabase/ssr`.
- `supabase/migrations/*` — the schema in §5 (RLS + trigger).
- `supabase/functions/score-match/` — service-role scoring job (§7), invoked after `pg_actuals` is populated.

**Pipeline extension:** after a WC match's events land, write `pg_actuals` for the six dimensions (reusing the same aggregations that feed the match-page viz), then invoke `score-match`, then refresh the leaderboard view.

---

## 11. Draft Build Order (to finalize in sprint planning)

> Draft only — we finalize sprints together next. Sequenced so something real ships fast.

- **Sprint A — Auth + foundation.** `@supabase/ssr`, Google/Apple/magic-link, anonymous auth, `profiles` + trigger, login UI, session handling.
- **Sprint B — Data model + lock.** Migrations for all `pg_*` tables, RLS policies, lock trigger, `pg_match_windows` seeded from kickoff timestamps.
- **Sprint C — Prediction UI (early dimensions).** Play button + `/predict` route; shot map, flanks, possession, shots-on-target in input mode; submit/lock; banker pick.
- **Sprint D — Scoring + leaderboard.** `score-match` edge function, the six scoring fns, `pg_actuals` write from pipeline, leaderboard view + page, results overlay.
- **Sprint E — Lineup dimensions + profile.** Pass-connections + formation input (lineup-gated), profile/CV page, titles/streaks/"Called It".

CI requirement (from existing sprint plan): every change is a branch → PR; `tsc --noEmit` + `npm run build` gate the merge. `npm run build` run once at checkpoint end, not per tweak.

---

## 12. Decisions (resolved in sprint planning)

1. ✅ **`/predict` = full route** (`app/worldcup/match/[match_no]/predict`), not a modal — cleaner state/lock handling and a shareable URL.
2. ✅ **Play anonymous, sign-in at Submit** — the whole predict flow is interactive signed-out; sign-in is required only to save/lock, with the draft preserved across the login round-trip via `localStorage`. Only saved predictions count for the leaderboard.
3. ✅ **Scoring = manual "release results"** admin action per match, not automatic.
4. ✅ **Start with Sprint A** (auth foundation) — everything depends on it.

### Still to tune (not blocking)
- **Username claim** — at signup, or lazily before first leaderboard appearance? (Leaning: at signup, with an auto-suggested handle.)
- **Which 4 dimensions** are the truly-shippable first cut if we must trim for the group stage?
- Exact **`k` constants and zone grid** for shot map / shots-on-target scoring — tune against a few finished matches before launch.
