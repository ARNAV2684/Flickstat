<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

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
