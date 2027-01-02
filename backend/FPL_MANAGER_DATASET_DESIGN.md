# FPL manager-gameweek dataset — design brainstorm

Storing per-gameweek **manager** data (squads, transfers, captaincy, chips,
outcomes) in our own database, so that future FPL prediction and team-making
models have something to train on.

Started 2026-10-19 on `vedant/UI-fixes-player-profile`, as a structured
brainstorm (one question at a time, every answer recorded).

**STATUS: brainstorming — understanding phase. No schema is agreed and nothing
here is built.** The section "Training-data inventory" is a draft list of
*requirements*, not a schema. The schema comes after the understanding lock
(§5).

How to continue this document: read §1 for what already exists, §2 for every
question asked and the answer given, §3 for the decisions those answers
produced, and §6 for the questions still to ask. Append to §2 and §3 as you
go; do not rewrite earlier answers. If an answer changes, add a new entry that
supersedes the old one and say so.

---

## 1. Context — what exists today (reviewed 2026-10-19)

### 1.1 The player side is already well covered

| Table | Grain | What it gives a model |
|---|---|---|
| `raw_fpl_element_history` (0108) | player × fixture | points, minutes, goals/assists, xG/xA/xGC, BPS, ICT, defcon, price, ownership, transfers in/out |
| `raw_fpl_element_history_past` (0108) | player × past season | career totals |
| `fpl_player_daily` (0107) | player × day | price, ownership, form, status, chance of playing |
| `fpl_price_changes`, `fpl_status_changes` (0106) | append-only events | exact price moves and injury-news transitions |
| `raw_fpl_fixtures` (0106) | fixture | FDR, kickoff, score, team codes |
| `raw_fpl_teams` (0106) | team | strength ratings |
| `raw_fpl_events`, `raw_fpl_chips`, `raw_fpl_phases`, `raw_fpl_element_types` (0106/0107) | lookups | deadlines, chip windows, squad rules |

### 1.2 The manager side is empty

Nothing persists manager data. `profiles.fpl_manager_id` (0106) is the only
link between a FlickStat account and an FPL entry. The Python services that
*fetch* manager data already exist in `backend/fantasy/services/` —
`manager.py` (profile, history, transfers), `picks.py`, `leagues.py` — but
their results are never stored.

### 1.3 Two problems that must be fixed before manager data accumulates

1. **No season key anywhere.** `raw_fpl_fixtures` is keyed on `fixture_id`,
   `raw_fpl_events` on `event_id`, `raw_fpl_element_history` on
   `(fpl_code, fixture_id)`. FPL reuses all of these every season, so at the
   August 2027 rollover the 2027/28 rows collide with or overwrite 2026/27.
   Models need multiple seasons; manager rows will reference these tables, so
   the season key has to exist first. (0106 already got the *player* identity
   right by keying on `code`; this is the same mistake one level up.)
2. **No point-in-time snapshot at the deadline.** `raw_fpl_elements` is
   overwritten in place, and `fpl_player_daily` is per calendar day, not tied
   to a deadline. A model's features must show what a manager could see *at the
   deadline* — price, ownership, flags, form — or training leaks future
   information.

### 1.4 Facts about the FPL API that constrain the design

- `entry/{id}/event/{gw}/picks/` is only available after the deadline, and
  past gameweeks stay readable **for the rest of the season**. So the current
  season can be backfilled, but **previous seasons' picks cannot be
  recovered** after the rollover. Every gameweek not captured this season is
  lost for good.
- `entry/{id}/history/` returns the whole season in one call: points, bench
  points, overall/GW rank, bank, team value, transfers made, hit cost, chips
  played, plus past-season ranks.
- `entry/{id}/transfers/` returns every transfer this season, with timestamps
  and prices.
- **Selling prices are not public.** Only purchase prices (from transfers) and
  price history are. Selling price = purchase + floor(gain / 2) has to be
  *derived*, which matters because it is the real budget constraint.
- **Free transfers banked are not exposed either.** They have to be derived
  from the transfer and hit history under that season's rules.
- Pre-deadline drafts (what a manager *nearly* did) are only on authenticated
  endpoints and are out of reach.

---

## 2. Question log

### Q1 — What should the future models do?

Options offered: decision models · player points (xPts) · personalised
advice · rank/outcome forecast. Multi-select.

**Answer:** Decision models, player points (xPts), personalised advice.
(Rank/outcome forecasting not selected.)

### Q2 — Whose gameweek data should be stored?

Options offered: linked users + sampled cohort · linked users only · users +
top managers only · users + their mini-leagues.

**Answer (user's words):** "I personally think it will be better to save the
data of the linked users, as well as a sampled cohort, which will be the top
few teams. But the issue is: that I need a clear distinguishing factor between
the data that is linked with FlickStat and the data that is not linked
(sample)."

Follow-up noted at the time: one manager can be in **both** groups (a
FlickStat user who is also in the top cohort), and linking/unlinking happens
over time. So "linked vs sample" cannot be a single fixed column on the fact
rows; it needs to be **membership with provenance and validity dates**. To be
designed.

### Q3 — How is the "top teams" cohort defined?

Options offered: freeze once and track all season · freeze + small random
control · re-pick top N every GW. The risk raised: re-picking each gameweek
stores only the survivors (survivorship bias), so a model learns that risky
moves always pay off.

**Answer:** Freeze + small random control.

### Q4 — How big is the tracked cohort?

Budget given: ~2–3 calls per manager per gameweek, ~1 call/sec with the
current client (1s politeness sleep), GitHub Actions jobs capped at 6h.

**Answer:** ~5k top + ~2k random (~7k managers, ~15–20k calls/GW, ~5h in
one job; ~250k manager-gameweeks per 38-GW season).

### Q5 — What happens to a linked user's stored data on unlink or account deletion?

Options offered: sever the link but keep the FPL rows · delete their rows
entirely · keep everything.

**Answer (user's words):** "Even if the user deletes their FlickStat account,
we will keep the FPL data with us."

Still open from this answer: whether the **profile ↔ manager link** survives
account deletion, or only the FPL rows do. Resolved by Q6.

### Q6 — Does the profile ↔ manager link survive account deletion?

Options offered: drop the link but keep the rows · keep the link too.

**Answer:** Drop the link, keep the rows. The FPL rows stay usable for
training; nothing ties them back to the deleted account. The manager's
membership becomes "formerly linked" with no user id attached.

### Q7 — Backfill the current season?

Context given: we are around GW8 of 2026/27; past-GW picks are readable until
the season ends and then lost.

Options offered: backfill GW1–now then go weekly · start from the next GW ·
backfill linked users only.

**Answer:** Backfill GW1–now for linked users + cohort (~56k picks calls,
spread over several nights), then one run per gameweek.

### Q8 — Where is the cohort frozen, given the GW1 backfill?

Problem raised: choosing "today's top 5k" and backfilling GW1–8 selects
managers *because* those weeks went well, so the backfilled weeks are selected
on their outcome (look-ahead / survivorship bias).

Options offered: current top 5k with the backfilled GWs flagged · select by
last season's finish (no look-ahead, slower to build) · current top 5k with no
flag.

**Answer:** Current top 5k (+ 2k random), frozen now. Rows for gameweeks
**before the freeze** are stored but flagged `selected_on_outcome`, so
training can exclude or down-weight them. Rows from the freeze gameweek
onward are clean.

### Q9 — When does each weekly run capture a gameweek?

Options offered: one pass after the GW is `data_checked` · two passes (picks
just after the deadline, outcomes after `data_checked`).

**Answer:** One pass after `data_checked`. Picks do not change after the
deadline, so nothing is lost by waiting, and there are no partial rows.

### Q10 — How is the missing season key on the existing tables handled?

Options offered: fix first as a prerequisite · fix alongside in the same PR ·
defer until before the August 2027 rollover.

**Answer:** Fix first, as a prerequisite. One migration adds `season` to
`raw_fpl_fixtures`, `raw_fpl_events` and `raw_fpl_element_history`, backfills
it, and widens their primary keys; the `get_fpl_*` RPCs reading those tables
are updated with it. The manager tables build on season-keyed data from day one.

### Q11 — Supabase plan, and where do raw payloads live?

Context given: ~4M pick rows (~0.5 GB with indexes) a season, plus ~0.8 GB a
season if every raw payload is kept in Postgres.

Options offered: Pro, parsed in Postgres with raw to Storage · Pro,
everything in Postgres · Free plan (500 MB cap) · not sure.

**Answer:** Pro plan. Parsed columns live in Postgres; raw payloads go
gzipped into a Supabase Storage bucket (one file per GW per run), so any
field can still be re-derived later without bloating the DB.

### Q12 — How does training code read the data?

Options offered: versioned Parquet exports · direct Postgres reads ·
undecided.

**Answer:** Versioned Parquet exports. An export job writes frozen,
point-in-time training tables to Parquet in Storage; training never queries
the production DB, and a dataset version never changes once written.

### Q13 — What happens when part of a weekly run fails?

Options offered: resumable with a gap report · all-or-nothing per GW · best
effort with no tracking.

**Answer:** Resumable + gap report. Each manager-GW is recorded done/failed in
a run ledger; re-running fetches only what is missing; a GW counts as complete
at ≥99% coverage; remaining gaps are logged, never silently dropped. Retries
stay possible until the season ends.

### Q14 — Are linked users told their history is stored for training?

Options offered: notice at link time · notice + opt-out toggle · no notice.

**Answer:** Notice at link time. One line in the connect-your-FPL-team flow
plus a privacy-policy entry. No opt-out toggle for now.

### Q15 — Store linked users' mini-league context?

Options offered: membership + standing only · also rivals' squads · not now.

**Answer:** Membership + standing only: which classic leagues each linked user
is in, and their rank and gap to the leader each GW. It comes from the
`entry/{id}` call already being made, so it costs no extra requests. Rivals'
squads are not stored.

### Q16 — What happens to the cohort at the next season?

Options offered: new cohort each season frozen after GW1 · keep the same
managers forever · same managers + fresh top-up.

**Answer (user's words):** "For now, we'll be saving each and every manager's
data with us. That is the same managers, plus a fresh top-up, but it is
subject to change according to the requirements later."

Interpreted as: **once tracked, a manager is never dropped**; each season adds
a fresh top + random draw on top. Explicitly provisional.

Consequence flagged at the time: the population grows every season (~7k →
~14k in 2027/28, ~35k calls/GW), which exceeds one 6h Actions job. By the
2027/28 rollover the weekly run needs sharding across parallel jobs, or a
tracking rule that retires inactive managers.

---

## 3. Decision log

| # | Decision | Alternatives considered | Why |
|---|---|---|---|
| D1 | Models in scope: decision, xPts, personalised | + rank forecast | User choice (Q1). xPts mostly uses existing player tables; decision and personalised models are what require manager data. |
| D2 | Population = linked users ∪ frozen top cohort ∪ random control | linked only; top only; mini-leagues | Q2 + Q3. Linked users serve personalisation; the cohort gives volume and skill; the control gives contrast. |
| D3 | Linked vs sample must be clearly distinguishable | — | Explicit user requirement (Q2). Membership with provenance, not a single flag, because the two groups overlap and change over time. |
| D4 | Cohort frozen at one point, tracked all season regardless of rank movement | re-pick per GW | Avoids survivorship bias and broken partial histories (Q3). |
| D5 | Cohort size ~5k top + ~2k random | 1.5k; 15k | Fits one Actions job per GW without sharding (Q4). |
| D6 | FPL rows are kept after account deletion | delete rows; keep everything | User choice (Q5). |
| D7 | On account deletion the user id ↔ manager link is dropped; membership becomes "formerly linked" with no user id | keep the link | Q6. Rows stay trainable without retaining personal linkage after the person leaves. |
| D8 | Backfill GW1–current of 2026/27, then weekly | start next GW; backfill linked only | Q7. Past-season picks are unrecoverable after the rollover; early-season decisions (the GW1 draft, first wildcards) are high-value. |
| D9 | Cohort frozen now from current standings; pre-freeze GWs flagged `selected_on_outcome` | select by prior-season finish; no flag | Q8. Simple to build, and honest about the bias; the flag lets training decide. The flag applies to the top cohort; the random control is far less affected but carries the flag too, for uniformity (to confirm). |
| D10 | One capture pass per GW, after `data_checked` | two passes | Q9. Complete rows only; fits the existing cron model. |
| D11 | Season-key retrofit of fixtures/events/element history ships first, as its own prerequisite migration | same PR; defer | Q10. Manager rows reference these tables; the rollover would otherwise corrupt them. |
| D12 | Pro plan: parsed columns in Postgres, raw payloads gzipped to Supabase Storage | raw_json in Postgres; compact free-tier layout | Q11. Keeps the DB lean while preserving re-derivability. Departs from the 0106 `raw_json` column convention, on purpose, because of volume. |
| D13 | Training reads versioned Parquet exports, not Postgres | direct reads; defer | Q12. Reproducible runs; no training load on production. |
| D14 | Resumable runs with a per-manager-GW ledger; GW complete at ≥99%; gaps logged | all-or-nothing; best effort | Q13. Missing rows are not random (they skew toward odd accounts), so gaps must be visible. |
| D15 | Notice at link time + privacy-policy entry; no opt-out yet | notice + opt-out; none | Q14. The account linkage is what makes this personal data. |
| D16 | Linked users: league membership + rank/gap per GW; no rivals' squads | rivals' squads; nothing | Q15. Zero extra requests; bounded population. |
| D17 | Tracked managers are never dropped; each season adds a fresh top + random draw (provisional) | fresh cohort each season; same cohort only | Q16. Maximises longitudinal data. Cost: unbounded budget growth, so sharding is needed by 2027/28. |
| D18 | **Supersedes D6 and D7.** Deleting a FlickStat account deletes that manager's saved FPL rows too, unless another profile links the same team (2026-12-26) | keep the rows without the link | The privacy policy promises to delete an account "and its data entirely", and an FPL id alone still leads to the manager's public name. Nothing automates this yet: requests come by email. |
| D19 | Team name (per season) and manager name are now stored. The manager name is private and is cleared once no profile links the team (2026-12-26) | read both from FPL each time | The team page must work when FPL is down, and it shows both. The privacy policy says so. |
| D20 | `scrapers/fpl_managers.py` runs daily on GitHub (by hand until 2027-01-02), for linked managers only, and also saves every player's points (2026-12-26) | nightly or every-five-minutes job | The page reads finished gameweeks from our tables; the current one stays on the FPL API. |

---

## 4. Training-data inventory (DRAFT — requirements, not schema)

What each model needs, grouped by grain. ✅ = already stored, ⚠️ = stored but
needs a season key or point-in-time fix, ❌ = not stored.

### 4.1 Manager × gameweek — the decision and its outcome (all ❌)

- **Squad at the deadline:** the 15 picks (as `fpl_code`, not element id),
  slot 1–15 (= bench order), multiplier, captain, vice-captain.
- **Chip played** that gameweek, and **chips still available** after it.
- **Budget state:** bank, team value, derived selling value per pick.
- **Free transfers available** (derived), transfers made, hit cost.
- **Transfers made:** player in, player out, both prices, timestamp (timing
  relative to price moves and team news is itself a signal).
- **Automatic substitutions:** what was picked vs what actually played.
- **Outcomes:** GW points, bench points, GW rank, overall rank, and the
  points the squad then scores over the next k gameweeks (the reward for
  decision models).

### 4.2 Manager — slow-changing attributes (all ❌)

- Started-event (late joiners), past-season finishes from `history.past`
  (skill prior), cohort membership and provenance (§3 D3).
- For the random control: the rank band it was sampled from and the **sampling
  weight**, so population-level statistics can be reconstructed rather than
  read off a biased sample.

### 4.3 Player × gameweek, as of the deadline (⚠️)

- Price, ownership %, status/news/chance of playing, form, cumulative
  underlying stats *up to the previous gameweek*, set-piece orders, next-N
  fixtures with FDR. Exists today only as "now" (`raw_fpl_elements`) or per
  day (`fpl_player_daily`); needs a `(season, event, fpl_code)` deadline
  snapshot.

### 4.4 Player × fixture outcome (⚠️)

- Points, minutes and the full stat line are in `raw_fpl_element_history`,
  but keyed without a season. Double and blank gameweeks need
  fixture → gameweek aggregation (0130 already does this for reads).

### 4.5 Gameweek × season context (⚠️)

- Deadline, DGW/BGW flags, average and top score, most-captained, chip-play
  counts (in `raw_fpl_events.raw_json`), total players.
- **Season rules:** scoring rules (defcon points are new in 2025/26), chip
  set (two of each per half since 2025/26), free-transfer banking cap. A model
  trained across seasons must know which rules applied.

### 4.6 Lineage, attached to everything

- Season, ingestion run id, `scraped_at`, source endpoint, and enough raw
  payload to re-derive a field that was not parsed at the time (same reasoning
  as `raw_json` in 0106, but see the storage note below).

### 4.7 Rough storage arithmetic (to be confirmed)

~7k managers × 38 GW = ~266k manager-gameweeks a season. One row per pick is
~4M rows a season; raw picks JSON at ~3 KB each is ~800 MB a season. Whether
that fits depends on the Supabase plan, so it is an open question, not a
decision.

---

## 5. Understanding lock

**Proposed 2026-10-19 — awaiting the user's confirmation.** No design is
proposed until this is confirmed.

### 5.1 Understanding summary

- **What:** a weekly pipeline that stores manager × gameweek FPL data (squad,
  captaincy, bench order, chips, transfers, budget, outcomes) plus
  point-in-time player context, in Postgres, with raw payloads in Storage and
  versioned Parquet exports for training.
- **Why:** to train three model families: decision models (transfers,
  captain, bench, chips), player xPts, and personalised advice.
- **Who is stored:** linked FlickStat users, a top-5k cohort and a 2k random
  control, frozen now. Once tracked, a manager is never dropped; a fresh draw
  is added each season.
- **The linked/sample line:** membership with provenance and dates, not a
  column on the fact rows, because the groups overlap and change. Account
  deletion drops the user link but keeps the rows.
- **Prerequisite:** season-key retrofit of fixtures, events and element history
  ships first.
- **Operation:** GW1–8 backfill (flagged `selected_on_outcome`), then one
  resumable pass per GW after `data_checked`, with a gap ledger.
- **Non-goals:** rival squads; pre-deadline drafts; any model training or
  feature engineering; real-time/mid-GW cohort data; anything in the frontend
  except the link-time notice.

### 5.2 Assumptions (not explicitly confirmed)

- A1. Each season's top-up draw is frozen after GW1.
- A2. The random control is sampled uniformly across overall-league rank
  bands (stratified), and each manager carries a sampling weight.
- A3. The `selected_on_outcome` flag is applied to every pre-freeze row,
  random control included, for uniformity.
- A4. Ingestion lives under `backend/` proper (pipeline work, per CLAUDE.md),
  reuses `fantasy.services.master` for every FPL call, and runs from a new
  Actions workflow triggered by the external scheduler like the others.
- A5. Manager tables follow the raw-layer convention: RLS on, no policies,
  service-role only, no foreign keys. Linked users read their own history
  through a SECURITY DEFINER RPC if a feature ever needs it.
- A6. Politeness stays at the current client's ~1 call/sec; no attempt to go
  faster against FPL.
- A7. Derived fields (selling price, free transfers banked) are computed at
  export time from stored facts, not stored as authoritative columns.
- A8. Point corrections FPL makes after `data_checked` are rare enough to
  ignore, except that the next run's `history` call refreshes outcome columns
  for earlier GWs.

### 5.3 Open (non-blocking)

- Sharding strategy before 2027/28 (D17).
- Whether pre-freeze random-control rows really need the flag (A3).

---

## 6. Open questions (to ask next, one at a time)

1. ~~Account link after deletion~~ — answered in Q6.
2. ~~Consent/notice~~ — answered in Q14.
3. ~~Capture timing~~ — answered in Q9.
4. ~~Backfill~~ — answered in Q7.
5. ~~Cohort freeze point~~ — answered in Q8 (2026/27) and Q16 (later seasons).
   Still open: the freeze point for each season's top-up draw (assumed: after
   GW1).
6. ~~Season key retrofit~~ — answered in Q10.
7. ~~Storage/plan limits~~ — answered in Q11.
8. ~~Training access~~ — answered in Q12.
9. ~~Reliability~~ — answered in Q13.
10. ~~Linked-user extras~~ — answered in Q15.
