# Typography

How Flickstat sets type. Read this before any UI change that adds or edits
text. The source of truth is `app/globals.css` ("FLICKSTAT TYPOGRAPHY
SYSTEM"); this file explains how to use it. Preview every preset at
`/dev/typography` (`app/dev/typography/page.tsx`).

## The rule

**Set text with one preset class, not hand-rolled font utilities.**

```tsx
// Yes
<h1 className="text-h1 text-greys-50">Bukayo Saka</h1>

// No
<h1 className="font-grotesk text-2xl leading-8 font-bold tracking-tight">Bukayo Saka</h1>
```

A preset sets family, size, line height, weight and tracking in one class.
Colour, spacing and layout stay with the caller.

## Families

| Role | Family | Used by |
|---|---|---|
| Display | Space Grotesk | `text-h1`, `text-title-*` |
| Body and interface | DM Sans | `text-body-*`, `text-label-*` |
| Data and numbers | Geist Mono | `text-stat-*`, `text-eyebrow` |

All fonts load through `next/font` in `app/layout.tsx`.

- **Do not add a font** or load another `next/font` family without asking.
- **Do not use Outfit** (`--font-outfit`) in new text. Only a few existing
  components read it, and the brand wordmark uses it. It has no utility and
  should not get one.
- **Do not write `font-sans`, `font-mono`, `font-grotesk` or `font-body`** to
  pick a family for UI text. The presets name their families directly.
  `font-grotesk` and `font-body` are interim names that will be renamed.

## Presets

Sizes are size/line height in px, mobile → desktop. Presets with two sizes
switch at `md` (768px) by themselves.

### Display: Space Grotesk

| Class | Size | Weight | Use for |
|---|---|---|---|
| `text-h1` | 24/30 → 32/36 | 700 | Player and team profile names, main page headings |
| `text-title-large` | 20/26 → 24/30 | 700 | Large card titles, match-header team names, secondary page headings |
| `text-title-medium` | 18/24 → 20/26 | 700 | Major section headings (shot map, results, match stats) |
| `text-title-small` | 16/22 → 18/24 | 700 | Top-performer names, secondary card titles, smaller section headings |
| `text-title-xs` | 16/22 | 600 | Compact card titles, comparison headings, prominent team names |

### Body and interface: DM Sans

| Class | Size | Weight | Use for |
|---|---|---|---|
| `text-body-large` | 16/24 | 400 | Biographies, long-form explanations, analytical summaries |
| `text-body-medium` | 14/20 | 400 | General body text; nationality, position, age, height |
| `text-body-small` | 12/18 | 400 | Secondary info: club under a name, metadata, tooltips, captions |
| `text-label-medium` | 14/20 | 600 | Navigation, primary buttons, names in lists and rows, main tabs |
| `text-label-small` | 12/16 | 600 | Filter buttons, compact tabs, legends, stat descriptions, secondary buttons |

### Data: Geist Mono (all tabular numbers)

| Class | Size | Weight | Use for |
|---|---|---|---|
| `text-stat-hero` | 40/40 → 56/56 | 700 | Main match score, hero grades, the one big number on a page |
| `text-stat-large` | 26/30 → 32/36 | 700 | League position, headline goals / assists / xG |
| `text-stat-medium` | 22/26 → 24/28 | 700 | Key-number and stat cards, shot-map totals |
| `text-stat-small` | 16/20 | 600 | Grades, match-stat values, percentiles, xG / xA, possession |
| `text-stat-xs` | 12/16 | 500 | Standings numbers, appearances, compact tables, event minutes, chart axes |
| `text-eyebrow` | 10/14 | 600, uppercase, 0.12em | Section, competition, metric and card labels |

## Using presets

- **Pick by role, not by size.** A section heading is `text-title-medium`
  even where 18px "looks" like body text elsewhere.
- **Change size at a breakpoint with another preset:**
  `text-body-small sm:text-body-medium`, `text-title-small md:text-title-large`.
  Do not mix a preset with raw `text-sm` / `lg:text-xl` sizes.
- **Overriding one property is fine** (`font-bold`, `normal-case`,
  `leading-none`), in any class order. Keep it rare; if you need it often,
  the preset is probably wrong for that role.
- **Use `cn()` from `lib/utils.ts`** to combine classes. It knows the preset
  names, so `cn("text-h1", "text-greys-50")` keeps both.

## Hard rules

- **Nothing smaller than 12px**, except `text-eyebrow` (10px). Do not
  hand-roll 10–11px labels (`text-[10px]`, `text-[11px]`); use `text-eyebrow`.
- **No arbitrary font values**: no `text-[13px]`, `leading-[1.3]`,
  `tracking-[1.5px]`, `font-[500]`.
- **No inline `style` for fonts** (`fontSize`, `fontFamily`, `fontWeight`)
  in HTML text.

## When the presets do not apply

Text that is drawn into a fixed space keeps its own sizing:

- SVG and canvas labels, pitch markers, shirt numbers, chart internals
- The `flickstat` wordmark and logo lockups

Say so in a comment where you size text by hand.

## Adding or changing a preset

Ask first. A new preset must be added in **both** `app/globals.css` and the
preset list in `lib/utils.ts`; otherwise `cn()` reads it as a colour and drops
it. Then run `npm run audit:tailwind` to refresh `scripts/audit-tailwind.md`.
