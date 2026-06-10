# FlickStat — Prediction Game Sprint Plan

**Date:** June 9, 2026
**Spec:** `docs/PREDICTION_GAME_SPEC.md`
**Repo:** github.com/ARNAV2684/Flickstat (private)
**Live:** flickstat.com (Vercel)

> Finalized decisions: full `/predict` route · **login-gated** submissions · **manual** results release · start with **Sprint A**.

---

## How We Work (unchanged)

Same flow as `SPRINT_PLAN_2.1-2.4.md`:
1. `git checkout main && git pull origin main`
2. `git checkout -b azeem/<sprint>`
3. Work + commit specific files (never `git add .` — can leak `.env`)
4. Push → Vercel preview → PR → review → merge
5. CI (`tsc --noEmit` + `npm run build`) gates the merge.
6. `npm run build` run **once at checkpoint end**, not per tweak (use `tsc`/eslint while iterating).

---

## Sprint A — Auth Foundation  ← **start here, today**

**Branch:** `azeem/prediction-game-spec` (current) → split into `azeem/pg-sprint-a-auth` for the PR.
**Goal:** A user can sign in (Google / Apple / magic-link), a `profiles` row exists, sessions work across server + client.

### What changes
- Add `@supabase/ssr`; create server + client Supabase clients (cookie-based sessions) without breaking the existing static/anon analytics pages.
- `profiles` table + `on auth.users` trigger that auto-creates a profile on signup.
- Login UI + magic-link / OAuth callback route under `app/(auth)/`.
- Auth state in the WC surface (signed-in indicator; Submit prompts sign-in).

### Files
- `frontend/lib/supabase/server.ts`, `frontend/lib/supabase/browser.ts` (new SSR clients)
- `frontend/app/(auth)/login/page.tsx`, `frontend/app/(auth)/callback/route.ts` (new)
- `supabase/migrations/<ts>_profiles.sql` (new — table, trigger, RLS)
- `frontend/middleware.ts` or `proxy.ts` for session refresh (coordinate — danger zone per existing plan)

### Done when
Sign in with each provider works locally + on a Vercel preview; a `profiles` row is created on first sign-in; existing public pages still build static and render signed-out.

---

## Sprint B — Data Model + Lock

**Branch:** `azeem/pg-sprint-b-schema`
**Goal:** All `pg_*` tables exist with RLS + the server-side lock; windows seeded from kickoff timestamps.

### What changes
- Migrations for `pg_match_windows`, `pg_entries`, `pg_items`, `pg_actuals` (spec §5).
- RLS policies (self-manage entries/items, before-kickoff only) + lock trigger (belt-and-braces).
- `pg_leaderboard` view.
- Seed `pg_match_windows` from existing WC fixture kickoff times.

### Done when
A signed-in user can insert/update an entry before kickoff via RLS; writes are rejected after `kickoff_at` (tested); the view returns rows.

---

## Sprint C — Prediction UI (early dimensions)

**Branch:** `azeem/pg-sprint-c-predict-ui`
**Goal:** Play button → `/predict` route; submit + lock the four early dimensions; banker pick.

### What changes
- Add `mode="input"` to `shot-map.tsx`, `flank-attack.tsx`, `stat-bars.tsx` (territory, possession, shots-on-target).
- `app/worldcup/match/[match_no]/predict/page.tsx` + Play button on the WC match page (pre-kickoff only).
- `lib/queries/predictions.ts` — read/write entry + items.
- Banker selector (one dimension ×2). Submit = login-gated.

### Done when
A signed-in user submits a prediction for a real WC fixture, sees it locked, and cannot edit after kickoff.

---

## Sprint D — Scoring + Leaderboard

**Branch:** `azeem/pg-sprint-d-scoring`
**Goal:** Manual results release scores a match; global leaderboard live; results overlay.

### What changes
- `supabase/functions/score-match/` — the six scoring fns (spec §7), service-role.
- Pipeline step: write `pg_actuals` for the six dimensions from existing match aggregations.
- Admin **"release results"** action (manual trigger per match).
- `app/worldcup/leaderboard/page.tsx`.
- Results overlay: user's prediction over the real viz on the match/predict page.

### Done when
Releasing a finished match scores all entries, the leaderboard ranks users, and a user sees their guess overlaid on reality.

---

## Sprint E — Lineup Dimensions + Profile

**Branch:** `azeem/pg-sprint-e-profile`
**Goal:** Lineup-gated dimensions + the tactical-CV profile.

### What changes
- `mode="input"` for `match-pass-network.tsx` (top connections) + `formation-display.tsx`.
- Lineup gating via `pg_match_windows.lineups_released_at`.
- `app/u/[username]/page.tsx` — accuracy %, rank, badges.
- Titles / streaks / "Called It" (queries over `pg_items`).

### Done when
Pass-connections + formation open at lineup release and lock at kickoff; profiles show accuracy, rank, and at least one specialist title.

---

## Sequencing

```
Sprint A  Auth foundation        ← today (everything depends on it)
Sprint B  Data model + lock      ← can overlap A (pure DB)
Sprint C  Prediction UI (early)  ← needs A + B
Sprint D  Scoring + leaderboard  ← needs B + C
Sprint E  Lineup dims + profile  ← needs C + D
```

First shippable milestone = A + B + C + D with the four early dimensions. Pass-connections, formation, and the profile layer (E) follow as upgrades during the tournament.
