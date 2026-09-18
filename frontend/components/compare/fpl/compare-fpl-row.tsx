/**
 * One row of the FPL band, and the helpers that decide who wins it.
 *
 * Shared by every block so the band reads as one thing. The grammar is
 * `CompareStatTable`'s, deliberately unchanged: the winner renders at full
 * opacity in that player's colour, the loser muted, and a row with no winner
 * renders both sides mid-white.
 *
 * NEUTRAL ROWS MATTER MORE HERE THAN ON THE STAT TABLE. "Owned by 12% vs 73%"
 * has no winner — high ownership is safety and low is upside — and neither
 * does price. Highlighting one side would assert something the number does not
 * say, so `winner: null` is a real answer rather than a missing one.
 */

export type Winner = "A" | "B" | "tie" | null;

export interface CompareFplRowData {
  label: string;
  aDisplay: string;
  bDisplay: string;
  winner: Winner;
  /** Small grey line under the values, e.g. a rank beneath a rate. */
  aSub?: string | null;
  bSub?: string | null;
}

export const DASH = "—";

export function fmt(value: number | null | undefined, dp = 1): string {
  if (value == null) return DASH;
  return value.toFixed(dp);
}

/** Higher wins. A missing value never wins; equal is a tie. */
export function higher(a: number | null, b: number | null): Winner {
  if (a == null && b == null) return null;
  if (a == null) return "B";
  if (b == null) return "A";
  if (a === b) return "tie";
  return a > b ? "A" : "B";
}

/** Lower wins — goals conceded, xGA, and any rank (1st is best). */
export function lower(a: number | null, b: number | null): Winner {
  if (a == null && b == null) return null;
  if (a == null) return "B";
  if (b == null) return "A";
  if (a === b) return "tie";
  return a < b ? "A" : "B";
}

/** "1st", "2nd", "3rd", "4th" … for the rank sub-line. */
export function ordinal(n: number | null): string | null {
  if (n == null) return null;
  const rem = n % 100;
  if (rem >= 11 && rem <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * What a screen reader hears for one row. The visual row says who wins with
 * COLOUR AND OPACITY ALONE, which is exactly what must not carry meaning on
 * its own — so the winner is stated in words here, and the three visual cells
 * are hidden from assistive tech so the row is not read twice.
 */
function spokenRow(row: CompareFplRowData, names: readonly [string, string]): string {
  const side = (name: string, value: string, sub?: string | null) =>
    `${name} ${value}${sub ? ` (${sub})` : ""}`;
  const verdict =
    row.winner === "A"
      ? ` ${names[0]} leads.`
      : row.winner === "B"
        ? ` ${names[1]} leads.`
        : row.winner === "tie"
          ? " Level."
          : "";
  return `${row.label}: ${side(names[0], row.aDisplay, row.aSub)}, ${side(
    names[1],
    row.bDisplay,
    row.bSub,
  )}.${verdict}`;
}

export function CompareFplRow({
  row,
  cA,
  cB,
  names,
}: {
  row: CompareFplRowData;
  cA: string;
  cB: string;
  /** The two players' names, for the spoken summary. */
  names: readonly [string, string];
}) {
  const aIsWinner = row.winner === "A";
  const bIsWinner = row.winner === "B";
  const neutral = row.winner === null || row.winner === "tie";

  const aClass = neutral
    ? "text-text-primary/65"
    : aIsWinner
      ? "text-text-primary"
      : "text-text-primary/25";
  const bClass = neutral
    ? "text-text-primary/65"
    : bIsWinner
      ? "text-text-primary"
      : "text-text-primary/25";

  return (
    <div
      role="group"
      aria-label={spokenRow(row, names)}
      className="grid grid-cols-[1fr_110px_1fr] items-center gap-1 px-3 py-2 sm:grid-cols-[1fr_150px_1fr] sm:gap-2 sm:px-4"
    >
      <div className="text-center" aria-hidden>
        <div
          className={`text-[14px] font-black leading-tight tabular-nums ${aClass}`}
          style={aIsWinner ? { color: cA } : undefined}
        >
          {row.aDisplay}
        </div>
        {row.aSub && (
          <div className="mt-0.5 font-mono text-[10px] leading-tight text-text-primary/35">
            {row.aSub}
          </div>
        )}
      </div>

      <div
        className="text-center font-mono text-[10px] uppercase leading-tight tracking-wide text-text-primary/45"
        aria-hidden
      >
        {row.label}
      </div>

      <div className="text-center" aria-hidden>
        <div
          className={`text-[14px] font-black leading-tight tabular-nums ${bClass}`}
          style={bIsWinner ? { color: cB } : undefined}
        >
          {row.bDisplay}
        </div>
        {row.bSub && (
          <div className="mt-0.5 font-mono text-[10px] leading-tight text-text-primary/35">
            {row.bSub}
          </div>
        )}
      </div>
    </div>
  );
}

/** A small heading inside the band, above a group of rows. */
export function CompareFplBlockHeading({
  title,
  blurb,
}: {
  title: string;
  blurb?: string;
}) {
  return (
    <div className="border-t border-white/[0.04] bg-white/[0.012] px-3 py-2.5 sm:px-4">
      <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-text-primary/55">
        {title}
      </h3>
      {blurb && (
        <p className="mt-1 text-[12px] leading-relaxed text-text-primary/40">
          {blurb}
        </p>
      )}
    </div>
  );
}
