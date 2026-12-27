<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Typography — read `TYPOGRAPHY.md` first

**Before any UI change that adds, edits or restyles text, read
[`TYPOGRAPHY.md`](TYPOGRAPHY.md) in this folder, and follow it.** This is
mandatory, not a suggestion, and it applies to every change, however small.

- Set text with the typography presets (`text-h1`, `text-title-*`,
  `text-body-*`, `text-label-*`, `text-stat-*`, `text-eyebrow`). Do not
  hand-roll family, size, line height, weight or tracking with raw Tailwind
  utilities, arbitrary values or inline styles.
- Do not add, load or switch fonts, and do not use Outfit in new text.
- If no preset fits, stop and ask. Do not invent sizes.

## League colors

League brand colors (Premier League, LaLiga, Serie A, Bundesliga, …) live in
`app/globals.css` as CSS custom properties — the fixed `--color-epl-*` /
`--color-laliga-*` / `--color-seriea-*` / `--color-bundesliga-*` tokens, plus
the theme-aware `.league-<slug>` scopes that resolve `--league-primary` /
`-accent` / `-secondary` / `-ink` / `-contrast` per competition.

**Always consume these through their generated Tailwind classes** —
`bg-epl-pink`, `text-league-primary`, `border-league-hairline`, etc. — not as
hardcoded hex values or raw `var(--color-...)` inline styles. Wrap a subtree
in `.league-<slug>` (slug matches `competitions.slug`) to theme it, and reach
for the generic `league-*` utilities so components stay league-agnostic
rather than branching per competition.

The one standing exception is `<canvas>` drawing (e.g.
`components/kokonutui/beams-background.tsx`), which can't read CSS custom
properties — that code takes hex literals as props but comments that they
must be kept in sync with the `globals.css` values.

## Greys

The project has **one** grey scale, defined in `app/globals.css` as
`--color-greys-*`:

| Step | Hex | Step | Hex |
|---|---|---|---|
| `50` | `#fafafa` | `500` | `#727272` |
| `100` | `#f5f5f5` | `600` | `#535353` |
| `200` | `#e6e6e6` | `700` | `#474747` |
| `300` | `#d3d3d3` | `800` | `#272727` |
| `400` | `#a3a3a3` | `900` | `#1a1a1a` |
| | | `950` | `#0b0b0b` |

**Every grey must come from this scale, through its generated Tailwind
classes** — `bg-greys-700`, `text-greys-400`, `border-greys-800`,
`fill-greys-500`, with an opacity modifier where needed (`bg-greys-900/80`).
Strictly:

- **No hex or rgb grey literals** — not in an arbitrary class
  (`bg-[#0a0a0a]`, `text-[#888]`), not in an inline `style`, not in a prop.
- **No Tailwind built-in grey palettes** — `neutral-*`, `zinc-*`, `gray-*`,
  `slate-*`, `stone-*`.
- **No new grey tokens and no new steps.** If none of the eleven fits, pick the
  nearest one; do not add a twelfth or reach for an in-between hex.

Older code still carries hardcoded greys (`#0a0a0a`, `#0a0a0f`, `#141418`,
`bg-neutral-900`, …). That is legacy awaiting migration, not a pattern to copy
— do not reproduce it in new or edited code, and do not mass-migrate it unless
asked.

The one standing exception is the same as for league colours: code that cannot
read a class or a CSS custom property (`<canvas>` drawing, the `app/api/og/*`
image routes). There, use the hex of a step from the table above — never a grey
that is not on the scale.

## Oranges

The project has **one** coral/orange scale, defined in `app/globals.css` as
`--color-orange-*`. It is built around the brand accent: `orange-500` is
`#ff4f38`, the same value as the `accent` token.

| Step | Hex | Step | Hex |
|---|---|---|---|
| `50` | `#fff3f1` | `500` | `#ff4f38` |
| `100` | `#ffe3df` | `600` | `#ed2e15` |
| `200` | `#ffccc5` | `700` | `#c8230d` |
| `300` | `#ffa89d` | `800` | `#a5200f` |
| `400` | `#ff7664` | `900` | `#882114` |
| | | `950` | `#4b0c04` |

**Every coral or orange must come from this scale, through its generated
Tailwind classes** — `text-orange-300`, `bg-orange-900`, `border-orange-500`,
`fill-orange-400`, with an opacity modifier where needed (`bg-orange-500/10`).
Strictly:

- **No hex or rgb coral/orange literals** — not in an arbitrary class
  (`bg-[#FF4F38]`, `text-[#E0432F]`), not in an inline `style`, not in a prop.
- **No new orange tokens and no new steps.** If none of the eleven fits, pick
  the nearest one.
- **This scale replaces Tailwind's built-in `orange-*`.** The class names are
  the same but the values are ours — `bg-orange-500` is `#ff4f38`, not
  Tailwind's orange. Do not expect the stock palette.
- **In new code, write `orange-500` rather than `accent`.** The existing
  `text-accent` / `bg-accent` / `outline-accent` classes render the same
  colour and still work; they are simply the older name for it.

Older code still carries hardcoded corals and oranges (`#FF4F38`, `#E0432F`,
`#F0584A`, `#FF7F50`, `rgba(255,79,56,…)`, …). That is legacy awaiting
migration, not a pattern to copy — do not reproduce it in new or edited code,
and do not mass-migrate it unless asked.

The standing exception is the same as for greys and league colours: code that
cannot read a class or a CSS custom property (`<canvas>` drawing, the
`app/api/og/*` image routes) uses the hex of a step from the table above.

## Match filter chips — icon sizes

In the match filter chips (the per-fixture tags under the pass map, shot map
and similar viz cards), sizes are fixed, on desktop and mobile alike:

- **Team badge (opponent crest): 20×20.** `w-5 h-5` plus `width={20}
  height={20}` on the `<img>`. A badge-less opponent's letter fallback is the
  same 20×20 circle; the "All matches" chip has no badge and no circle.
- **Home / away icon: 16×16.** Render it with
  `components/player/venue-icon.tsx` (`<VenueIcon venue={…} on={…} size={16} />`),
  which draws `public/icons/home.svg` / `public/icons/away.svg`. Use it instead
  of a "(H)" / "(A)" text suffix, and omit it when `neutralVenue` is set
  (World Cup fixtures have no home side).

Text sizes are fixed too:

- **Match chips: team name 12px, date 10px.** "All matches" counts as a name.
- **Category chips** (All passes / All shots / Progressive …): **label 12px,
  count 10px.**

## Fantasy team page — where a gameweek comes from

`/fantasy/team` has to keep working when FPL is down, so finished gameweeks are
read from our own tables and only the rest from the FPL API.

- **Saved gameweek:** `lib/queries/fpl-saved.ts`, our tables only. They are
  filled by `backend/scrapers/fpl_managers.py`, run by hand once per gameweek.
- **Current gameweek, or one not saved yet:** the FPL API, through `lib/fpl`.
- **FPL not answering:** the newest saved gameweek, with `FplSquad.awaiting`
  naming the missing one. Nothing saved: the `unavailable` notice.

`assemble()` in `lib/queries/fpl-team.ts` makes that choice. Add a new
team-page read there, for both sources. Three rules:

- **The `get_my_fpl_*` functions take no manager id.** The database finds the
  team from the session. Call them with the session client and never cache them
  across requests.
- **Work out the current gameweek from the deadlines**, as `getSavedGameweeks`
  does. The stored flag is copied nightly and is wrong for hours after a deadline.
- **Pass `budgetMs` to a `lib/fpl` call when there is something else to show.**
  Without it, an FPL that never replies holds the page for about 25 seconds.

## Database map — `db-schema.html`

`db-schema.html` in the project root shows every table and view: columns, keys,
links and what each one is for. Check it before proposing a new table or column.

After any migration that changes a table or view in `public` has been applied,
run `node supabase/scripts/update-db-schema.mjs` from the project root, give each
new table a line in the file's `schema-areas` block, add any undeclared foreign
key it reports to `schema-links`, and commit the file with the migration. Never edit its `schema-data` block by hand. The repo is public, so
keep row data, exact row counts and access rules out of it.

## Database access when the Supabase MCP is down

If the Supabase MCP server is unavailable or its tools fail, query the database
with `psql` from `C:\Users\SQY-User\Desktop\supabase-work` instead. The
connection string is `DATABASE_URL` in that folder's `.env`.

- **psql is not on PATH.** Call it by full path:
  `"/c/Program Files/PostgreSQL/18/bin/psql.exe"`.
- **The password contains an unescaped `@`**, so passing `DATABASE_URL` as-is
  makes psql read part of the password as the host. URL-encode the password
  (split on the *last* `@`) before connecting.
- **Never print the connection string or password** in output, logs or replies.
  Read `DATABASE_URL` into a shell variable and pass it straight to psql.
- Prefer read-only queries; confirm with the user before any write, DDL or
  destructive statement.
