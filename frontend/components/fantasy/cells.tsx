import type { ReactNode } from "react";

/**
 * How a number looks anywhere in the fantasy area.
 *
 * WHY THIS FILE EXISTS. Three surfaces in the same right-hand column and the
 * table below it render the same kinds of value: an absent stat, a fixed-point
 * number, a signed price movement, a label-and-value row. They were each
 * growing their own copy — `columns.tsx` held `DASH`/`num`/`priceDelta` for the
 * replacement table, `fpl-gameweek-panel.tsx` held `Row`, and the dossier was
 * about to be the third. An em dash that is 25% opacity in one place and 30% in
 * another, or a delta that carries its sign in the table and not in the panel,
 * reads as two different products stacked on one page.
 *
 * NOTHING HERE KNOWS WHAT AN FPL PLAYER IS. Every export takes a number, a
 * string or children. That is deliberate: these are presentation primitives,
 * and the moment one of them accepts an `FplCandidate` it stops being reusable
 * by the panel that does not have one. Derivations live in
 * `lib/utils/fpl-stats.ts`; the registries that map a player onto these live in
 * `replacements/columns.tsx` and `dossier/metrics.tsx`.
 */

/**
 * An em dash, not a zero. Absent and nil are different facts.
 *
 * A player with no xG recorded and a player with 0.00 xG are not the same
 * claim, and a table that prints `0.00` for both is asserting something it does
 * not know.
 */
export const DASH = <span className="text-text-primary/25">—</span>;

/** A fixed-point number, or the dash when there is nothing to show. */
export function num(value: number | null | undefined, dp = 0): ReactNode {
  if (value == null) return DASH;
  return value.toFixed(dp);
}

/**
 * A signed price movement, coloured and always carrying its sign.
 *
 * The `+` is explicit because a bare `0.3` beside a `-0.2` in the same column
 * reads as an absolute value at a glance. Zero renders as a dash rather than
 * `0.0`: "has not moved" is better said with nothing than with a number that
 * invites comparison.
 *
 * The sign is also what keeps this accessible — colour alone is the
 * highest-severity failure in the house UX set, and a red/green pair is its
 * textbook case. Never strip the glyph to save width.
 */
export function priceDelta(value: number | null | undefined): ReactNode {
  if (value == null) return DASH;
  if (value === 0) return DASH;
  const up = value > 0;
  return (
    <span className={up ? "text-result-win" : "text-result-loss"}>
      {up ? "+" : "−"}
      {Math.abs(value).toFixed(1)}
    </span>
  );
}

/**
 * One label-and-value line: mono micro-label left, tabular figure right.
 *
 * THE SHAPE THE WHOLE COLUMN IS BUILT FROM. The gameweek panel, the transfers
 * panel's totals and every dossier metric are this row, so it is the reason
 * those three read as one thing rather than three cards that happen to be
 * stacked.
 *
 * `semantic` SWITCHES THE ELEMENTS, NOT THE LOOK. The gameweek panel is a list
 * of unrelated figures and a plain `div` is honest about that. A dossier
 * section is a set of term/definition pairs, which is what `<dl>` means, and a
 * screen reader announces "Saves per 90, 3.4" instead of two loose strings. The
 * classes are identical in both modes on purpose — if these ever diverge
 * visually, the panels stop matching and the reason will not be obvious.
 *
 * The outer `div` is kept in semantic mode because HTML permits a `div`
 * grouping a `dt`/`dd` pair inside a `dl`, and the row needs one box to hold
 * the flex layout. `dd` gets an explicit `m-0`: browsers give it an inline
 * start margin, and relying on Tailwind's preflight to have zeroed it is a
 * dependency this row should not have.
 */
export function StatRow({
  label,
  children,
  title,
  semantic = false,
}: {
  label: string;
  children: ReactNode;
  /** Spelled out, for the native tooltip. Say what it MEANS, not what it is. */
  title?: string;
  /** Render as a `dt`/`dd` pair, for use inside a `<dl>`. */
  semantic?: boolean;
}) {
  const labelClass =
    "font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35";
  const valueClass =
    "font-mono text-[14px] font-semibold tabular-nums text-text-primary/85";

  return (
    <div className="flex items-baseline justify-between gap-3 py-2" title={title}>
      {semantic ? (
        <>
          <dt className={labelClass}>{label}</dt>
          <dd className={`m-0 ${valueClass}`}>{children}</dd>
        </>
      ) : (
        <>
          <span className={labelClass}>{label}</span>
          <span className={valueClass}>{children}</span>
        </>
      )}
    </div>
  );
}
