# Fantasy (FPL) — UI and UX

**Read this before wireframing or restyling anything under `/fantasy`.** It
describes what is on screen today, what each piece shows, how the user moves
through it, and the rules a redesign has to keep. It deliberately leaves out
data fetching, caching and server/client plumbing — none of that constrains a
wireframe. Where a component lives is given so you can open it; the code's own
docblocks explain the reasoning behind every choice below in far more detail.

State as of 15 November 2026, branch `vedant/fpl-optimizations` at `9b137ba`,
**after the "Fantasy Flow" revamp** (pick a player → his facts and suggested
replacements beside the pitch → compare one head-to-head, previewed on the
pitch → the full replacements workspace) and the **team-ID guide page**
(`/fantasy/fpl-team-id`, §2). Sections 4–8 describe the page as it is now; §11
lists which of the critique's pain points the revamp closed.

---

## 1. FPL in one page — only what appears on screen

Fantasy Premier League (FPL) is a free game run by the Premier League. Each
manager owns a **squad of 15 real players** and scores points from what those
players do in real matches.

| Concept | What it means for the UI |
|---|---|
| **Squad** | 15 players: 2 GKP, 5 DEF, 5 MID, 3 FWD. Max **3 from any one club**. |
| **XI and bench** | 11 start and score; 4 sit on the bench in a fixed **order** (1st sub comes on first if a starter doesn't play). Bench order matters; never re-sort it. |
| **Formation** | Any legal split of the XI (e.g. 3-4-3, 4-4-2, 3-5-2). Rows on the pitch have 1–5 cards. |
| **Captain / vice** | Captain's points are doubled (`C`). Vice (`V`) takes over if the captain doesn't play. Triple Captain chip makes it ×3 (`3C`). |
| **Gameweek (GW)** | The season is 38 gameweeks. Each has a **deadline**; after it the squad is locked and FPL publishes it. Before it, FPL will not show the squad for that week. |
| **Price** | Players cost £3.5m–£15m-ish, moving in £0.1m steps as people buy/sell. **Selling price** is only half of any rise since you bought — so the "budget" we show can be optimistic by up to £0.2m. |
| **Bank** | Unspent money. Budget for a replacement = outgoing player's price + bank. |
| **Transfers** | Swaps between gameweeks. Beyond the free ones each costs **−4 points ("hit")**. We cannot see how many free transfers a manager has (public API doesn't say), so we never show that number. |
| **Chips** | One-off boosts, each available **once per half-season** (GW1–19 and GW20–38): Wildcard, Free Hit, Bench Boost, Triple Captain. States: available / used / upcoming / expired. |
| **Flags** | FPL marks injured/doubtful players with a status and a % chance of playing (75/50/25/0) plus a news string ("Knock – 75% chance"). |
| **Fixture difficulty (FDR)** | FPL rates each fixture 1–5 (lower = easier). Fixture strips show the opponent's short code, **UPPERCASE = home, lowercase = away**, tinted green for easy (1–2), grey for medium (3), red for hard (4) and a deeper red for the hardest (5) under `/fantasy/team`. The compare and player pages keep the older green/amber/red. |
| **Live / bonus** | While a gameweek is in play points update. Bonus (1–3 pts) is decided from **BPS**; before it's confirmed we show it as *provisional*. |
| **Ranks** | Overall rank (among ~11M managers) and gameweek rank. Lower is better; "up" means the number fell. |
| **Ownership** | % of all managers who own a player; transfers in/out this GW predict price moves. |

**Our product's stance:** a **read-only mirror** of the manager's team plus
analysis. We cannot make transfers, set captains or play chips — there is no
write path to FPL. Nothing should look like a control that changes the team.
Copy is "suggestions, never predictions": facts, not buy/sell verdicts.

---

## 2. Routes and how users get there

```
Nav "Fantasy" (mobile bottom nav + desktop header)  →  /fantasy
   signed out              → landing page (pitch + carousel + CTA)
   signed in, no team id   → redirect /fantasy/connect
   signed in, team linked  → redirect /fantasy/team

"Where do I find it?" (landing CTA caption, connect form)  →  /fantasy/fpl-team-id
"Price changes" links (landing, connect, team page)        →  /fantasy/fpl-price-changes
```

| Route | Who sees it | What it is |
|---|---|---|
| `/fantasy` | Signed-out only | Landing. Eyebrow "FANTASY", H1 "Fantasy, decided by data", one paragraph, **"Connect your team"** CTA (caption "Takes a sign-in and your team ID. **Where do I find it?**", the last part a link to the guide), showcase carousel, CTA again, "Back to the leagues". No game brand name anywhere, by decision. |
| `/fantasy/connect` | Signed in (else → `/login?next=…`) | Eyebrow "FANTASY", H1 "Connect your FPL team" (or "Your FPL team" when linked), one line, then the one-field form and "Back to Fantasy". If no team linked, the showcase carousel sits above it. noindex. |
| `/fantasy/fpl-team-id` | Anyone (public, indexed, in the sitemap) | **Team-ID guide**: where the number is and whether it's safe to give. See below. |
| `/fantasy/fpl-price-changes` | Anyone (public, indexed, in the sitemap) | **Price changes.** Countdown to the next update, FPL's own forecast per player (four labels only: Set to / Very likely to, rise / fall), filters and search. Watchlist and My squad need a sign-in; with no linked team it offers "Link your team", which returns here. Nothing past the next update is mentioned, by decision. A "Confirmed changes" tab is deferred. |
| `/fantasy/team` | Signed in | **The product.** Everything in §3–§6. |
| `/compare/[a]/[b]` | Anyone | Reached from a replacement row's **Compare** button (outgoing vs candidate). Has an FPL head-to-head band. "Back" returns to the team page with `gw`/`st` intact. |
| `/player/[slug]` | Anyone | Full player profile with an FPL panel. Reached via "Profile →" / "View profile →" links. |
| `/fpl` | Nobody (unlinked) | Stand-alone hero page with a dead "Analyse My Team" button. Not part of the flow. |

### Connect form (`components/fantasy/manager-id-form.tsx`)
- Label **"FPL TEAM ID"**, numeric keyboard, placeholder `1234567`, autofocus,
  pre-filled when already linked. Help: "Open your team on the FPL site and look
  at the address: `/entry/1234567/` — that number. Pasting the whole link works
  too."
- Button: "Connect team" / "Update team" → "Saving…" → "Opening your team…",
  then straight to `/fantasy/team`.
- Inline red errors: not a number / no such team / not signed in.
- "Disconnect this team" muted text button when linked (no confirm step).
- Under everything, a shield icon and one line: "Your team ID is public: it's
  the number in your own FPL address. We never ask for your FPL password.
  **Where do I find my ID?**" (link to the guide). It answers the two reasons
  people stall at this box: not knowing where the number is, and not being
  sure they should give it out.
- Does **not** show the linked team's name back (known gap).

### Team-ID guide (`app/fantasy/fpl-team-id/page.tsx`)
A static, single-column article (max 512px phone, 672px md). Unlike the rest
of `/fantasy` it is **public and indexed**: it answers a question people search
for, and it emits FAQPage structured data. It is the one fantasy page that
**names FPL**, because a guide to an FPL number has to; a footer disclaimer
says we are not affiliated.

Top to bottom:
1. Eyebrow "FANTASY · GUIDE", H1 "Find your FPL team ID", one paragraph (the
   number after `/entry/` on your Points page; public; not a password).
2. **Address-bar illustration**: a mock browser bar reading
   `fantasy.premierleague.com/entry/1234567/event/12` with the ID highlighted
   in orange and "↑ Your team ID" under it. It scrolls sideways on a narrow
   phone rather than wrapping. Caption: "Example only."
3. **On a computer**: three numbered steps (sign in, open Points and not Pick
   Team, read the number after `/entry/`, not `/event/`).
4. **On your phone**: three steps (Points page, share and copy the link, paste
   it into notes or straight into FlickStat), plus "No app?" fallback.
5. **Is it safe?**: a paragraph, then two cards side by side from md: "What
   it shows" (check icons) and "What it can't do" (X icons). Under them, a
   shield note on what FlickStat does with the number, linking to the connect
   page and the privacy policy.
6. **Watch out**: three cards for numbers that aren't your team ID (a
   mini-league ID, the gameweek number, a number from someone else's
   screenshot), then a reminder that pasting the whole link is fine.
7. **FAQ**: six `<details>` disclosures with a rotating chevron.
8. CTA box "Got your number?" → `/fantasy/connect`.
9. Disclaimer line.

The "Watch out" copy must stay true to what the form accepts: a pasted
`/entry/<id>` link is **not** a mistake.

### Showcase carousel (`components/fantasy/showcase/`)
Three slides, each eyebrow + title + blurb + a **non-interactive** live preview
(420px tall mobile, 460px md+, bottom fade):
1. "YOUR TEAM — Your squad, on the pitch" (real pitch)
2. "HEAD TO HEAD — Two players, one decision" (compare band; only if data)
3. "EVERY PLAYER — Everything on one player" (dossier body)

Swipe + scroll-snap, ‹ dots › and Pause/Play (44px targets), auto-advance 6s,
pauses on hover/focus, no autoplay under reduced motion. Mobile: stacked; md+:
5:7 text/preview columns.

---

## 3. `/fantasy/team` — the five page states

Only one is the pitch. Each non-pitch state is a centred notice card
(`fpl-state-notice.tsx`: eyebrow, title, body, and always a way out).

| State | Tone | Eyebrow / title | Way out |
|---|---|---|---|
| No team linked | neutral | "Not connected" / "Link your FPL team" | CTA → `/fantasy/connect` |
| Team id not found | alert | "Team not found" / "FPL doesn't recognise that team ID" | CTA "Update your team ID" |
| Deadline not passed (start of season) | neutral | "Waiting on the deadline" / "Gameweek N hasn't locked yet" | Big D/H/M/S countdown |
| FPL down | alert | "Couldn't reach FPL" / "Fantasy Premier League didn't answer" | Retry button |
| **ok** | — | the page below | — |

While loading, a skeleton reserves: summary bar (152px), deadline strip (66px),
pitch box (by aspect ratio), side panel (220px) — so nothing jumps.

**URL contract:** `?gw=` (gameweek being viewed) and `?st=` (reach step for
replacements) are in the URL and shareable. **Which player is selected is NOT
in the URL** — on purpose: two managers can own the same player, so a shared
link must never open with someone else's selection. Keep this in any redesign.

---

## 4. Desktop layout (≥ 1024px) — what is where today

Container: up to **1800px** wide (wider than the rest of the site's 1152px).
`lg` = 1024px is the main breakpoint; `xl` (1280px) adds the left column, and
the replacements workspace has one more of its own at 1180px (§6).

The page has **two views**, swapped in place under the same header: the
**team view** (below) and the **replacements workspace** (§6). The header is
the same in both.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ SUMMARY BAR  Team · manager   GW PTS 78 +17 vs avg · TOTAL · RANK ▲ · VALUE   │
│                                                    ┌ GW13 deadline ────────┐ │
│                                                    │ 2d 04h 11m  Sat 11:00 │ │
├──────────────┬─────────────────────────┬───────────┴───────────────────────┤
│ LEFT ASIDE   │ Squad-as-of note (only  │ PLAYER RAIL                       │
│ Before the   │ when it applies)        │                                   │
│ deadline     │ [‹] Gameweek 12 ▾ [›]   │ nothing selected:                 │
│  flagged ×N  │ ┌─────────────────────┐ │   "No player selected"            │
│  Bank        │ │       PITCH         │ │   Worth a look first (≤3)         │
│  Prices →    │ │  GKP / DEF / MID /  │ │   Bank                            │
│  Chips       │ │  FWD rows           │ │                                   │
│ ──────────── │ │ ── Bench ────────── │ │ player selected:                  │
│ Gameweek 12  │ │ GK   1st  2nd  3rd  │ │   header · facts chips            │
│  avg/high/bn │ └─────────────────────┘ │   4 stat groups + Next five       │
│  Transfers   │ 3-4-3 · tap a player…   │   Suggested in (5 avatars)        │
│              │ How subs work · legend  │   See all replacement options →   │
│              │                         │                                   │
│              │                         │ comparing: head-to-head card      │
└──────────────┴─────────────────────────┴───────────────────────────────────┘
```

From 1024 to 1279px there is no left column: the pitch and the rail sit side
by side, and the left aside's two panels sit side by side beneath them.

**Sizing facts that drive the layout:**
- The pitch (with its bench) is a fixed **400:468 portrait**. Its width is
  `max(580px, min(720px, 100vw − 470px − aside, (100dvh − 14rem) × 400/468))` — sized by
  viewport **height**, floored at 580px so everything on a card is 12px or more.
  On a 900px-tall laptop the whole pitch, bench included, just fits.
- The pitch track is exactly the pitch's width (`PITCH_W` in `page.tsx`, the
  single definition). The left aside is `clamp(264px, 20.5vw, 336px)`
  (`ASIDE_W`). The rail gets everything else, floored at 320px.
- **The page is the only thing that scrolls.** The rail is at least as tall as
  the pitch, so their bottom edges line up, and grows when a player needs more
  room; it has no scrollbar of its own. While it is the longer of the two, the
  pitch column sticks under the site header so the squad stays in view
  (`rail/match-pitch-height.tsx`).
- Opening a head-to-head scrolls the page up to the top of the card if that
  would be under the site header.
- Everything about the squad comes from one load, so the page appears at once
  rather than in stages.

### 4.1 Header

**Summary bar** (`fpl-manager-bar.tsx`) — team, manager, GW points with "+N vs
average", total, overall rank with movement, GW rank, value. From `lg` up the
**deadline countdown** sits at its right end (`FplDeadlineBox` in
`fpl-deadline-strip.tsx`): neutral, amber under 24h, coral under 2h. Below `lg`
the separate deadline strip carries it instead.

### 4.2 Left aside (`aside/`, `xl` only)

Two panels, split by tense: what can still be done, then what happened.

1. **Before the deadline** (`aside/fpl-deadline-card.tsx`), in order of urgency:
   - One button per **flagged starter**: his face, his name and FPL's own news
     ("Knock - 75% chance of playing"). Pressing it selects him. With nobody
     flagged it says so.
   - **In the bank**, then a link to tonight's **price changes** (at `xl`;
     below that the link sits under the summary bar).
   - **Chips** (`FplChipRail variant="list"`): the current half only, one line
     per chip: Active · Until GW19 · Played GW4 · From GW20 · Expired GW19.
   - No free transfers: FPL does not give us that number (§10).
2. **Gameweek N** (`FplGameweekPanel variant="recap"`): Average · Highest ·
   Bench across the top, then **Transfers** (`fpl-transfers-panel.tsx`), which
   has two layouts:
   - **Ordinary week**: one row per move, who left beside who came in, with
     club and price at the time. Four show, the rest behind "Show all".
   - **Wildcard or Free Hit**: two lists, Out and In, dearest first, one line
     per player. Five show, the rest behind "Show all". It lists who actually
     changed: somebody bought and sold again in the same week is left out, and
     the line above gives both counts when they differ.
   - "−N hit" or "no points hit" sits under the heading in both.

### 4.3 Pitch column

**Squad-as-of note** (`fpl-pitch-notes.tsx`) — only on the latest gameweek
before the next deadline: transfers made now appear after it.

**Gameweek switcher** (`fpl-gameweek-switcher.tsx`) — `‹` / "Gameweek N ▾" /
`›`; the label opens a 1–38 grid. Each week is a real link (`?gw=N`) that keeps
`?st=`. Escape closes the grid (and only the grid).

**Pitch** (`fpl-pitch.tsx`, `fpl-squad-layout.tsx`) — half pitch, goal at the
**top**, rows GKP → DEF → MID → FWD downward. Each row stands on its own mown
stripe, and the penalty box ends between the keeper and the defence so no line
runs behind a name. The **bench** is a darker strip inside the same frame, in
FPL's order and **labelled by sub order** beside each head: "GK", "1st", "2nd",
"3rd". "How subs work" under the pitch explains it.

**Player card** (`fpl-player-card.tsx`, drawn from the parts in
`fpl-pitch-player.tsx`) — there is no box behind the player:
- **Cut-out on the grass**, club crest beside his head. No photo → a disc with
  his position code.
- **Badges at shoulder height**: armband on the left (C and 3C orange, V grey),
  flag on the right (`75%` / `Out`).
- **Solid plate** under him: short name, then one row of cells. A flagged player's
  whole name bar turns amber (doubt) or red (out).
- **The first cell is this gameweek**: his opponent until kick-off, his score
  after it. Then the next two fixtures (one on a phone). In a double gameweek
  the match still to play stays beside the score.
- **Score colours**: plain under 5, green on purple from 5, purple on green from
  10. Judged on his own points before the armband doubles them. Bench scores
  stay plain unless they count (Bench Boost). An orange ring means provisional
  bonus is included.

On a phone the card's text is 10px, growing with the pitch and reaching 12px at
a pitch about 430px wide (§10, rule 6).

**Selection** (`replacements/fpl-card-select.tsx`) — each card is a toggle
button (`aria-pressed`). Click → orange ring round his plate, the other 14
darken and lose colour (not opacity: the pitch lines would show through their
faces). Click again → deselect. **While a candidate is being compared or a "Suggested in" avatar is
hovered, the selected slot shows that candidate instead** (§5.3): his photo and
crest, his price in the first cell and his fixtures after it, a dashed green
outline and a "Preview" label across his chest — the real card stays underneath
so nothing on the pitch moves.

Under the pitch: "3-4-3 · tap a player for his numbers" (12px), "How subs
work", and the legend: home/away, the four difficulty colours, "already played"
and the 5+ / 10+ score colours.

---

## 5. Player rail ("About the player")

`rail/fpl-player-rail.tsx`. Opened by selecting a card, a "Worth a look first"
button, or a flagged starter in "Before the deadline". Appears as a skeleton
shaped like the final rail.

### 5.1 Nothing selected

"No player selected", one line on what tapping does, then **Worth a look
first** — up to three of your fifteen (`dossierSuggestions` in
`fpl-squad-signals.ts`), each a button with club disc, name and reason:
**Flagged** (amber), **Fixtures** (toughest next five), **Selling** (biggest net
transfers out), **Form** (form under 3, filling the last slot). Then Bank.

### 5.2 Player selected

1. **Header** — club-colour wash, photo, full name, `POS · CLUB · £7.5m ·
   Captain`, close button.
2. **Facts chips** (`dossier/dossier-signals.tsx`) — flag + FPL news, price
   moved, coming off early, fixture run. Facts, never verdicts.
3. **Four stat groups** (`rail/rail-stats.tsx`), 2×2:
   - **Availability** — Chance next · Minutes · Starts · Mins/start
   - **Returns** — Points · Form · Per game · Bonus
   - **Underlying** — xGI · xGI/90 · BPS · DC pts (goalkeepers "—")
   - **Market** — Price · Season (±) · Owned by · Net in GW
   Then **Next five**: five fixture pills and the mean difficulty.
4. **"Full profile →"** — the route to his profile page, which keeps the long
   per-position dossier (spine, set pieces, position block).
5. **Replacements** — the **Suggested in** box (§5.4) and the CTA **"See all
   replacement options for X · N defenders in budget · compare, sort and
   filter"**, which opens the workspace (§6). The box
   (`FplSuggestedInBox` in `rail/suggested-in.tsx`) is one component shared
   with the phone's player sheet, so the two cannot drift apart. Its heading
   row reads "SUGGESTED IN" with "budget £6.1m" on the right; while the list
   loads it shows five pulsing avatar placeholders. If it can't load, it says
   so in a sentence: "We don't hold a profile for this player yet…" or "We
   couldn't load replacements just now. Choose him again in a moment."

Jargon (xGI, BPS, DC, stretch, subs) is explained by **inline term notes**
(`fpl-term-tip.tsx`, copy in `lib/utils/fpl-glossary.ts`): the term is a
dotted-underline button, the note opens in the flow below it (one per region),
Escape closes it. `InfoTip` hover bubbles stay for table headers only.

### 5.3 Comparing (head-to-head)

Pressing a Suggested-in avatar (or Compare in the workspace table) replaces the
stats with `compare/fpl-h2h-card.tsx`:

- Two faces — your player left with an orange ring, the candidate right.
- Tags on the candidate: **In budget** / **Needs +£0.3m**, "Would be 4th XXX",
  and his flag.
- Six rows with split bars growing from the centre: Total points · Form ·
  Points per game · Bonus · Net transfers this GW · Fixtures, next 5 (avg
  difficulty, lower is better). The better value in each row is bold and
  carries a hidden "(ahead)".
- Tally: **"Gvardiol is ahead on 4 of 6 · saves £0.4m"** — rows where either
  side has no number are left out of the count. No verdict.
- **See full comparison** (`/compare/a/b`; greyed when either has no
  profile) · **Next candidate ›** with "3 of 41" · **Transfer in FPL ↗** (a
  plain outbound link, new tab).
- "← Replacements" (Esc) goes back. A line under the card says the pitch is
  showing him as a preview and nothing changes on FPL.

"Next candidate" walks **every buyable player** in the default Suggested order
(§5.4) — not just the five avatars. The rail, the workspace and the phone's
compare layer all walk the same list (`buyableInSuggestedOrder`).

### 5.4 "Suggested in" — how a player gets there

`lib/utils/fpl-suggest.ts`. **One composite number** decides it, built from
four per-position percentiles computed in SQL (migration 0154,
`get_fpl_replacement_candidates`) over the **whole position, ignoring price**,
among players with ≥90 minutes this season:

| Signal | Weight |
|---|---|
| Net transfers this GW (in − out) | 0.30 |
| Form | 0.25 |
| Points over the last 3 GWs | 0.25 |
| Fixture ease, next 3 GWs (blank = worst; a double scores a bonus) | 0.20 |

- A candidate is suggested when the composite is **≥ 0.65**; the rail shows
  the top **5**. Ruled-out players (0% / injured / suspended) are never
  suggested; any who would have made the list are named under "Left out:".
  Doubtful players stay in with their flag.
- **The score is never shown** (§10). Each avatar carries its strongest input
  as a plain fact instead: "+142k in this GW", "Form 7.4", "24 pts last 3",
  "Kind next 3 (avg 2.0)". Its badge is net transfers.
- **Nobody clears the bar:** the three closest are shown under "No defenders
  in budget clear the bar this week — closest options:", never called
  suggestions.
- Weights and threshold live in TS, so tuning them needs no migration.

**Until migration 0154 is applied**, every percentile is null: Suggested in
shows its empty sentence and the Suggested order falls back to total points.

---

## 6. Replacements workspace ("who could I swap him for?")

Desktop: `workspace/` — opened by the rail's CTA, it **replaces the team view
in place** (`FplTeamViews`) under the same header. Phones: the same right pane
inside a drawer (§7).

```
┌────────────────────────┬──────────────────────────────────────────────────┐
│ ← Back to team  [Esc]  │ REPLACEMENTS                          BUDGET     │
│ Squad-as-of note       │ Replace Josko Gvardiol                £6.1m      │
│ ┌────────────────────┐ │ DEF · MCI · £5.6m             £5.6m + £0.5m bank │
│ │  MINI PITCH (dots) │ │ [Search defenders or clubs]   Team [All clubs ▾] │
│ │  click = switch    │ │                  Stretch Exact│+0.1│+0.2│+0.5│    │
│ │  player            │ │ Order [Suggested first]                          │
│ └────────────────────┘ │ ┌──────────────────────────────────────────────┐ │
│ ▾ Bench · 4 (folds     │ │ NOW  Gvardiol (pinned baseline)              │ │
│   while comparing)     │ │ SUGGESTED IN                                 │ │
│ Head to head card      │ │ ALL OTHER DEFENDERS IN BUDGET                │ │
│ (when comparing)       │ │ OVER BUDGET, RULED OUT OR NOT ALLOWED        │ │
│                        │ └──────────────────────────────────────────────┘ │
│                        │ 34 in budget · 6 up to £0.2m over · 3 hidden     │
└────────────────────────┴──────────────────────────────────────────────────┘
```

**Left pane** — back button (focus returns to the CTA that opened it, and the
page scrolls back to where it was), the squad-as-of note, the **mini pitch**
(`fpl-mini-pitch.tsx`: kit-colour dots with names, captain and flag badges;
clicking a dot lists *his* replacements — it never deselects), the bench
(folds away while comparing), and the head-to-head card (§5.3).

**Right pane** (`fpl-replacement-workspace.tsx`, toolbar in
`workspace-toolbar.tsx`):

- **Search** — name, full name, club or club code.
- **No column picker.** The table always shows every column in the registry
  (§6.1), grouped, as it did before the workspace. It scrolls sideways inside
  its own container; the page never does. (Lenses — Returns / Value / Fixtures
  / All, at most seven columns each — were tried and removed, November 2026:
  they hid the metrics the old table showed.)
- **Team** — club filter, each option "Brighton · 3 affordable".
- **Stretch** — **Exact** · +0.1 · +0.2 · +0.5: how far past the budget the list
  reaches. Mirrors `?st=` with `history.replaceState` — no navigation, so the
  search, club and sort survive. Exact has no URL form. (There is no separate
  "Affordable only" checkbox: it would be Exact drawn twice.)
- **One table** — the affordable band and the stretch band merged. Default
  order **"Suggested"**, in three groups with dividers:
  1. **Suggested in** — clears the bar, ranked by score.
  2. **All other {position}s in budget** — everyone else who can be bought,
     doubtful included, by score; under 90 minutes last.
  3. **Over budget, ruled out or not allowed** — out first, then over budget
     ("needs +£0.2m"), then over the club limit ("would be 4th", action
     **Blocked**, disabled).
  Clicking a column header re-sorts the whole list and drops the dividers;
  "Suggested first" restores them. A new player or gameweek resets to
  Suggested; a keystroke or club change does not.
- **Compare** on each row opens the head-to-head in place (not `/compare`).
- **Empty list** — "No defenders at Brighton within £5.6m. Cheapest is X at
  £5.9m." with "Show up to £0.5m over budget" and "Clear search and club".
- **Footer** — "N in budget · M up to £x over · K hidden by search or club".
- The budget caveat (he has risen, so the real budget may be £0.2m lower)
  stays, only when it can be wrong.

**Escape** steps back one layer: an open term note, then the comparison, then
the workspace. Below 1180px the workspace is one column; from 1180px it is two
panes the height of the screen, each scrolling on its own.

### 6.1 The table (`replacements/replacement-table.tsx`, `columns.tsx`)
- Scrolls sideways inside its own box; the page never does. Sticky Player
  column left (club colour bar, badge, name, club code); the action column is
  pinned right from `lg`.
- **Pinned baseline row** — the outgoing player, tagged **NOW**.
- **25 rows**, then "Show 25 more — 25 of 87 shown". Sorting is instant (the
  whole band is in memory). Missing values sort last in both directions.
- The registry holds **34 columns** in 9 groups. Four are derived
  in memory: **Net GW** (in − out), **GW** (points in the viewed GW,
  live), **Pts/£m**, **Fix avg**.

| Group | Columns |
|---|---|
| Price | £ · ΔGW · Δ Season · Trend |
| Ownership | Own % · Trend · In · Out · Net GW |
| Returns | Pts · Form · PPG · G · A · Bns · BPS · GW · Pts/£m |
| Underlying | xG · xA · xGI · xGC |
| ICT | Infl · Crea · Thrt · ICT |
| Defence | DC · CS · GC · Sv |
| Minutes | Min · St |
| Fixtures | Fix avg · Next 5 |

---

## 7. Mobile (< 1024px) — a different page, not a narrower one

Container: house widths (max 512px phone, 768px md).

```
┌──────────────────────────┐
│ Summary bar              │
├──────────────────────────┤
│ Deadline strip (wraps)   │  countdown, bank, chips, flagged button
├──────────────────────────┤
│ Chip rail (2×2 per half) │
├──────────────────────────┤
│ [‹] Gameweek 12 ▾ [›]    │
│ PITCH + bench (sub order)│
│ formation · subs · legend│
├──────────────────────────┤
│ ▸ GAMEWEEK & TRANSFERS   │  collapsed: recap card + transfers
└──────────────────────────┘
```

Open, the "Gameweek & transfers" disclosure shows the **same recap card as
the desktop aside** (Average · Highest · Bench · Transfers), not the
full gameweek panel. The summary bar above already carries the score, rank
and value the full panel repeated.

Three stacked overlays (`components/ui/overlay-panel.tsx`), each closing by
backdrop tap, Escape, system Back, or its own back control; closing one lands
on the one beneath, exactly as it was left. All three slide in over 360ms and
out over 260ms; with reduced motion they appear and vanish.

1. **Layer 0 — player sheet** (`dossier/player-dossier-sheet.tsx`), on tapping
   a card. Opens at 60dvh, grows to 92dvh (grabber or scroll), swipe down to
   close. The **club's colour** fades down from the sheet's top edge, behind
   the grabber. **Closing clears the selection**, and he stays drawn until the
   sheet has slid away. Content = the desktop rail's:
   hero · facts chips · the four stat groups and Next five · **Suggested in**.
   Pinned footer: **"See all replacement options →"** (48px) and "Full
   profile →".
2. **Layer 1 — replacements drawer** (`replacements/replacements-drawer.tsx`),
   from the sheet's button, full width on a phone. Header: back · "Replacements"
   · "DEF · for Gvardiol" · BUDGET, pinned through every scroll. Body: **the
   workspace's right pane** (`variant="drawer"`): search, club, stretch and
   the one grouped table, with every column. The drawer variant drops the
   pane's own "Replace X" heading and budget block, because the pinned header
   already says both. The stretch control lives only in the toolbar now, not
   in the header. Below `lg` a line above the table says "Scroll the table
   sideways for every stat →".
3. **Layer 2 — head to head** (`compare/fpl-mobile-compare.tsx`), from a
   Suggested-in avatar in the sheet or Compare in the drawer. The same card as
   desktop, at 90dvh. **No pitch preview** — the pitch is covered on a phone.

All tap targets in these layers are ≥44px. The shared desktop controls get
there with a below-`lg` size: the toolbar's stretch pills, search box
and club select, its clear-search button, the table's Compare / Blocked
buttons, and the head-to-head card's buttons and "Transfer in FPL" link are
44px under 1024px and shrink back to their compact desktop size from `lg`.

---

## 8. User flows

**A. First visit (signed out)** — `/fantasy` landing → "Connect your team" →
login → `/fantasy/connect` (carousel + form) → paste ID or URL → `/fantasy/team`.
Unsure of the number? "Where do I find it?" (under the landing CTA) or "Where
do I find my ID?" (under the form) → `/fantasy/fpl-team-id` → its "Connect
your team" CTA → back to the form. Someone searching "FPL team ID" can also
land on the guide first.

**B. Weekly check-in (the core loop, typically before a deadline)**
1. Land on `/fantasy/team` → GW points vs average, rank movement, countdown.
2. "Before the deadline" (desktop) or the deadline strip's flagged button
   (phone) → opens a flagged starter.
3. Or a "Worth a look first" button, or any card.
4. The rail: facts chips, four stat groups, next five, **Suggested in**.
5. Hover an avatar → the pitch previews him in the slot. Click → head-to-head;
   **Next candidate** to walk the list.
6. **See all replacement options** → workspace: search, club, stretch;
   Compare any row; click another dot on the mini pitch to switch player.
   **Esc** / Back to team.
7. The transfer itself happens **on FPL** ("Transfer in FPL ↗").

**C. Look back** — the gameweek switcher re-renders the page for that week.
The selection, an open comparison (re-pointed at that week's numbers, or
closed if he is no longer in budget) and `?st=` are kept.

**D. Live gameweek** — summary bar goes green with "Live"; on each card the
opponent gives way to the score as his match kicks off; provisional bonus is
ringed in orange. The workspace's
**GW** column reads the same live numbers.

**E. Change or remove team** — `/fantasy/connect` → "Update team" or
"Disconnect this team".

---

## 9. Data available for the UI (no new backend needed)

So you know what a wireframe can show without asking for new data.

**Per manager / gameweek:** team name, manager name, GW points, total points,
overall rank (+ previous, for movement), GW rank, bank, team value, squad cost,
value change since last GW, transfers made, hit cost, points on bench,
provisional bonus, live flag, GW average score, GW highest score, next
deadline (name + time), latest locked GW, formation, active chip, all chip
states (per half), transfer moves this GW (out/in with prices at the time).

**Per squad player:** name, short name, photo, club, club colour, badge,
position, price, captain/vice/multiplier, starter or bench + bench order,
status, news, chance of playing, live points + breakdown + BPS + provisional
bonus, has-kicked-off, next 3 fixtures (opponent, home/away, difficulty,
finished), plus every per-player field below via the dossier.

**Per player (dossier + replacement rows):** total points, form, points per
game, minutes, starts, goals, assists, xG, xA, xGI, xGC, defensive
contribution, clean sheets, goals conceded, saves, penalties saved/missed,
cards, own goals, bonus, BPS, influence, creativity, threat, ICT, ownership %,
transfers in/out this GW, price change this GW and season, price history and
ownership history per GW, set-piece order (pens, corners, free kicks), next 5
fixtures with difficulty, link to full profile and to compare.

**Not available:** free transfers remaining, selling price (only an
estimate), team names of other managers/mini-leagues, predicted points,
anything that writes to FPL.

---

## 10. Rules a redesign must keep

1. **Read-only.** No controls that look like they change the team (transfer
   arrows, captain pickers, chip "play" buttons).
2. **Selection stays out of the URL**; `gw` and `st` stay in it.
3. **Facts, not verdicts.** No SELL/BUY badges, scores out of ten or traffic
   lights. Good news is shown alongside bad.
4. **Colour is never the only signal.** Every coloured meaning also has a
   word, sign, arrow or shape (e.g. transfers: arrow + "IN/OUT" + colour;
   rank chip: arrow + sign + colour; flags: % or status word).
5. **Every signed number carries a word.** Three different red minus numbers
   can sit near each other (hit, below average, rank drop); each is labelled
   ("−4 hit", "vs average", arrow chip). A bare "−4" was a real misreading bug.
6. **No tiny text:** data ≥12px. The one exception is the `text-eyebrow`
   preset (Geist Mono 10px, 600, uppercase, 0.12em) for section and metric
   labels; use it rather than hand-rolling a 10–11px label. **Known gap:** the
   pitch cards on a phone are 10px, because five of them share one row.
7. **Orange/coral = "active or important / do this"** (selection ring,
   active chip, armband, primary CTA, urgent deadline). Don't spend it on
   decoration. FPL green/purple is reserved for scores of 5 or more.
8. **Empty means absent, with a sentence where a slot would look broken.**
   Strips/boxes with nothing to say disappear; fixed slots (transfers, empty
   bands) say so in words.
9. **Bench order is FPL's, never re-sorted.** Captain points are shown
   multiplied.
10. **Never show free transfers** or a computed hit — only FPL's own numbers.
11. **Budget can be optimistic** — keep the caveat (or an equivalent) when the
    outgoing player has risen.
12. **3-per-club** players stay visible but marked, not hidden.
13. Pitch reads goal-at-top, GKP → FWD downward.
14. Touch targets ≥44px on mobile; reduced-motion respected everywhere.
15. **The "Suggested in" score is never shown** — not as a number, a bar, a
    rank or a badge. Each pick shows its strongest input as a fact instead.
16. **Every player who could replace him is listed**, never just the top few:
    the suggested ones first, everyone else after, the unbuyable last and
    marked.
17. **The head-to-head states a tally, not a winner** ("ahead on 4 of 6 ·
    saves £0.4m"); the money is beside it, never folded in.
18. **A preview is labelled as one** — dashed ring and the word "Preview" on
    the pitch, and a sentence in the rail saying nothing changes on FPL.

---

## 11. Known pain points

From the November 2026 design critique
(`.impeccable/critique/2026-11-07T10-55-13Z__frontend-app-fantasy.md`).

**Addressed by the revamp** (don't re-solve):
- Nothing led → the rail beside the pitch is the page's subject; the
  deadline sits in the header; flagged players are the first card on the left.
- Important things at the edges → deadline in the header, chips in the left
  aside, replacements beside the player (Suggested in) and one click away
  (workspace) instead of at the bottom of the page.
- No synthesis → Suggested in (a composite, never shown as a score) and the
  head-to-head tally.
- Jargon tooltip-only → inline term notes for xGI, BPS, DC, stretch and subs.
- Bench labels by position → by sub order, with "How subs work".
- Formation label 11px at 30% → 12px at 60%.
- Mobile 30-column table → still every column (lenses were tried and
  removed), with the sideways-scroll hint back above it.
- "See transfer replacements ↓" / "Replacements below" → "See all replacement
  options →" in every state.
- Rail re-ordered instantly → rail, comparison and workspace fade and rise in
  (8px, 0.4s; off under reduced motion); the bench folds.

**Still open:**
- No keyboard stepping through the 15 cards (Tab works; arrow keys do not).
- Suggest weights and threshold are first guesses — tune against a live
  gameweek once 0154 is applied.
- The long per-position dossier (spine, set pieces) is no longer on the team
  page at all — it lives on the player profile only.

---

## 12. File map

| Area | Files (`frontend/`) |
|---|---|
| Routes | `app/fantasy/page.tsx`, `app/fantasy/connect/page.tsx`, `app/fantasy/fpl-team-id/page.tsx` (guide), `app/fantasy/team/page.tsx`, `app/fantasy/team/layout.tsx` |
| Header | `components/fantasy/fpl-manager-bar.tsx`, `fpl-live-figure.tsx` (the bar's GW points, the only number that counts up when it changes), `fpl-deadline-strip.tsx` (strip + `FplDeadlineBox`), `fpl-chip-rail.tsx` |
| Left aside | `aside/fpl-deadline-card.tsx`, `fpl-chip-rail.tsx` (`variant="list"`, and `FplChipBadge`), `fpl-gameweek-panel.tsx` (`variant="recap"`), `fpl-transfers-panel.tsx`, `fpl-show-more.tsx` ("Show all"), `fpl-face.tsx` (round face, shared with the rail) |
| Pitch | `fpl-gameweek-switcher.tsx`, `fpl-pitch.tsx`, `fpl-squad-layout.tsx`, `fpl-player-card.tsx`, `fpl-pitch-player.tsx` (figure, badges, plate and cells, shared with the preview card), `pitch-type.module.css` (card type sizes), `fpl-fixture-pill.tsx`, `fpl-pitch-legend.tsx`, `fpl-pitch-notes.tsx`, `fpl-player-photo.tsx`, `replacements/fpl-card-select.tsx`, `replacements/fpl-preview-card.tsx` |
| Player rail | `rail/fpl-player-rail.tsx`, `rail/rail-stats.tsx`, `rail/suggested-in.tsx` (`FplSuggestedIn` avatars + `FplSuggestedInBox`, shared with the phone sheet) |
| Compare | `compare/fpl-h2h-card.tsx`, `compare/use-compare-walk.ts`, `compare/fpl-mobile-compare.tsx` |
| Workspace | `workspace/fpl-team-views.tsx`, `fpl-workspace.tsx`, `fpl-mini-pitch.tsx`, `workspace-controls.tsx`, `fpl-replacement-workspace.tsx`, `workspace-toolbar.tsx`, `use-stretch-band.ts` |
| Table | `replacements/replacement-table.tsx`, `columns.tsx`, `trend-line.tsx` |
| Phone overlays | `dossier/player-dossier-sheet.tsx`, `dossier/see-replacements-button.tsx`, `replacements/replacements-section.tsx`, `replacements/replacements-drawer.tsx`, `components/ui/overlay-panel.tsx` |
| State | `replacements/selection-context.tsx` (selection, compare, hover, workspace), `replacements/affordable-cache.tsx` (one affordable request per player and GW, shared), `replacements/player-replace-api.ts` (browser side of the replacements request), `dossier/dossier-context.tsx` |
| Logic | `lib/utils/fpl-suggest.ts` (composite, groups, orders), `lib/utils/fpl-replacements.ts` (`?gw=`/`?st=` parsing incl. `parseGameweek`, team-page hrefs), `lib/utils/fpl-glossary.ts`, `fpl-term-tip.tsx`, `fpl-squad-signals.ts` (flags, Worth a look first) |
| Data | `lib/queries/fpl-team.ts`, `lib/queries/fpl.ts`, `app/api/fantasy/player-replace/route.ts`, `supabase/migrations/0154_fpl_suggest_inputs.sql` |
| Kept for other pages | `dossier/player-dossier-panel.tsx` (`FplDossierBody`, used by the showcase) with its parts `dossier-section.tsx`, `dossier-slots.tsx`, `dossier-where.tsx` and the metric registry `metrics.tsx` (also read by the compare page); `dossier/dossier-column.tsx`'s desktop branch and `dossier-suggestions.tsx` |
| Not on screen | `fpl-squad-notes.tsx` (flagged / carrying-the-squad column): its import and render in `team/page.tsx` are commented out; the facts chips and "Before the deadline" cover it |
| Removed in the revamp | `replacements/replacement-panel.tsx`, `replacement-band.tsx`, `stretch-step-toggle.tsx`: the old two-band table and its `+0.1/+0.2/+0.5` links, replaced by the workspace's one table and toolbar stretch control. Older plans and comments may still name them. |
| Price changes | `app/fantasy/fpl-price-changes/page.tsx`, `prices/price-board.tsx`, `price-row.tsx`, `price-summary.tsx`, `lib/utils/fpl-prices.ts`, `lib/queries/fpl-prices.ts`, `lib/actions/fpl-watchlist.ts`, `lib/fpl/services/prices.ts`, `supabase/migrations/0173_fpl_price_board.sql` |
| States / shared | `fpl-state-notice.tsx`, `fpl-deadline.tsx`, `fpl-retry-button.tsx`, `cells.tsx`, `info-tip.tsx` |
| Entry | `manager-id-form.tsx`, `showcase/fantasy-showcase.tsx`, `showcase/showcase-carousel.tsx` |
| Design reference | `docs/design/fantasy-flow-revamp.html` — the bundled prototype this layout came from. Layout and flow only; its colours were never used. |
