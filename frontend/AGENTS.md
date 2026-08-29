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
