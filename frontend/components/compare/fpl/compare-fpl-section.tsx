import { FplPlayerPhoto } from "@/components/fantasy/fpl-player-photo";
import { getFplComparePair, type FplComparePlayer } from "@/lib/queries/fpl-compare";
import { lightenIfVisible } from "@/lib/utils/match-colors";

/**
 * The FPL head-to-head band, between the radar and the heatmap.
 *
 * The rest of this page answers "which of these two is the better footballer".
 * This band answers "which of these two do I actually own", which is a
 * different question: it is about price, ownership, what the game PAYS for the
 * position each player is registered in, and what each of them is about to
 * play.
 *
 *
 * THE GATE IS THE QUERY'S, NOT THIS COMPONENT'S.
 *
 * `getFplComparePair` returns null unless BOTH players are FPL players, so a
 * La Liga pairing renders nothing at all — no heading, no empty card, no gap.
 * That is why this component returns `null` rather than a "no FPL data" state:
 * on a Barcelona-vs-Madrid page an FPL band would be noise, not information.
 *
 *
 * IT MUST NOT HOLD UP THE RADAR.
 *
 * The page awaits one large `Promise.all` and renders everything after it.
 * This section is deliberately NOT in that array — it is awaited here, inside
 * its own `<Suspense>`, so the radar and the stat table paint on schedule and
 * a pairing that will never show a band costs the page one cached lookup.
 */

interface Props {
  lensIdA: string;
  lensIdB: string;
  /** The same two colours the radar and the stat table already resolved. */
  cA: string;
  cB: string;
}

/** Winner per row. `null` = no winner exists for this metric (see below). */
type Winner = "A" | "B" | "tie" | null;

interface HeadlineRow {
  label: string;
  aDisplay: string;
  bDisplay: string;
  winner: Winner;
}

const DASH = "—";

function fmt(value: number | null | undefined, dp = 1): string {
  if (value == null) return DASH;
  return value.toFixed(dp);
}

/** Higher wins, nulls never win, equal is a tie. */
function higher(a: number | null, b: number | null): Winner {
  if (a == null && b == null) return null;
  if (a == null) return "B";
  if (b == null) return "A";
  if (a === b) return "tie";
  return a > b ? "A" : "B";
}

function pointsPerMillion(p: FplComparePlayer): number | null {
  const price = p.row.price;
  if (!price) return null;
  return p.row.total_points / price;
}

function headlineRows(a: FplComparePlayer, b: FplComparePlayer): HeadlineRow[] {
  const ppmA = pointsPerMillion(a);
  const ppmB = pointsPerMillion(b);

  return [
    {
      label: "Total points",
      aDisplay: String(a.row.total_points),
      bDisplay: String(b.row.total_points),
      winner: higher(a.row.total_points, b.row.total_points),
    },
    {
      label: "Form",
      aDisplay: fmt(a.row.form),
      bDisplay: fmt(b.row.form),
      winner: higher(a.row.form, b.row.form),
    },
    {
      label: "Points / game",
      aDisplay: fmt(a.row.points_per_game),
      bDisplay: fmt(b.row.points_per_game),
      winner: higher(a.row.points_per_game, b.row.points_per_game),
    },
    {
      label: "Points per £m",
      aDisplay: fmt(ppmA),
      bDisplay: fmt(ppmB),
      winner: higher(ppmA, ppmB),
    },
    {
      // NEUTRAL, deliberately. Cheaper is not better — a £4.5m defender and a
      // £14m forward are not competing on price, and highlighting one would
      // assert something the number does not say.
      label: "Price",
      aDisplay: `£${a.row.price.toFixed(1)}m`,
      bDisplay: `£${b.row.price.toFixed(1)}m`,
      winner: null,
    },
    {
      // NEUTRAL too, and this one matters more. High ownership is safety,
      // low ownership is upside; which the reader wants is the reader's call.
      label: "Owned by",
      aDisplay: a.row.ownership == null ? DASH : `${fmt(a.row.ownership)}%`,
      bDisplay: b.row.ownership == null ? DASH : `${fmt(b.row.ownership)}%`,
      winner: null,
    },
  ];
}

function PlayerIdentity({
  player,
  colour,
  align,
}: {
  player: FplComparePlayer;
  colour: string;
  align: "left" | "right";
}) {
  const wash = player.club?.colour ? lightenIfVisible(player.club.colour) : colour;
  const right = align === "right";

  return (
    <div
      className={`flex items-center gap-2.5 rounded-[var(--radius-card)] px-3 py-2.5 ${
        right ? "flex-row-reverse text-right" : "text-left"
      }`}
      style={{ background: `linear-gradient(${right ? "270deg" : "90deg"}, ${wash}14, transparent)` }}
    >
      <span className="relative size-11 shrink-0 overflow-hidden rounded-full bg-text-primary/[0.04] text-[14px]">
        <FplPlayerPhoto
          fplCode={player.row.fpl_code}
          ourPhotoUrl={player.row.photo_url}
          positionShort={player.position}
        />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[14px] font-semibold leading-tight text-text-primary">
          {player.row.web_name}
        </p>
        <p className="mt-0.5 truncate font-mono text-[11px] uppercase tracking-wide text-text-primary/45">
          {player.position} · {player.club?.shortName ?? player.row.club_short}
        </p>
      </div>
    </div>
  );
}

function Row({ row, cA, cB }: { row: HeadlineRow; cA: string; cB: string }) {
  // The stat table's dominant-value grammar, unchanged: winner at full
  // opacity in the player's colour, loser muted, neutral rows mid-white so
  // neither side reads as suppressed. A third visual language on one page
  // would make this band look bolted on, which is exactly what it must not be.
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
    <div className="grid grid-cols-[1fr_110px_1fr] items-center gap-1 px-3 py-2 sm:grid-cols-[1fr_150px_1fr] sm:gap-2 sm:px-4">
      <div
        className={`text-center text-[14px] font-black leading-tight tabular-nums ${aClass}`}
        style={aIsWinner ? { color: cA } : undefined}
      >
        {row.aDisplay}
      </div>
      <div className="text-center font-mono text-[10px] uppercase leading-tight tracking-wide text-text-primary/45">
        {row.label}
      </div>
      <div
        className={`text-center text-[14px] font-black leading-tight tabular-nums ${bClass}`}
        style={bIsWinner ? { color: cB } : undefined}
      >
        {row.bDisplay}
      </div>
    </div>
  );
}

/**
 * Reserves the band's height while it streams, so the heatmap below does not
 * jump when it lands. Roughly the real height rather than exactly: a pairing
 * that turns out not to be FPL collapses this to nothing, which is a shrink
 * the reader never sees because it happens before paint.
 */
export function CompareFplSkeleton() {
  return (
    <div
      className="h-[280px] animate-pulse rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018]"
      aria-hidden
    />
  );
}

export async function CompareFplSection({ lensIdA, lensIdB, cA, cB }: Props) {
  const pair = await getFplComparePair(lensIdA, lensIdB);
  if (!pair) return null;

  const rows = headlineRows(pair.a, pair.b);
  const crossPosition = pair.a.position !== pair.b.position;

  return (
    <section
      aria-labelledby="compare-fpl-heading"
      className="overflow-hidden rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018]"
    >
      <div className="border-b border-white/[0.04] px-3 py-3 sm:px-4">
        <h2
          id="compare-fpl-heading"
          className="font-mono text-[12px] font-semibold uppercase tracking-widest text-text-primary/70"
        >
          Fantasy Premier League
        </h2>
        <p className="mt-1 text-[12px] leading-relaxed text-text-primary/45">
          Which of these two to own — after gameweek {pair.event}.
          {crossPosition && (
            <>
              {" "}
              They are registered in different positions ({pair.a.position} and{" "}
              {pair.b.position}), so the game scores them differently.
            </>
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 px-2 py-3 sm:gap-3 sm:px-3">
        <PlayerIdentity player={pair.a} colour={cA} align="left" />
        <PlayerIdentity player={pair.b} colour={cB} align="right" />
      </div>

      <div className="divide-y divide-white/[0.03] border-t border-white/[0.04]">
        {rows.map((row) => (
          <Row key={row.label} row={row} cA={cA} cB={cB} />
        ))}
      </div>
    </section>
  );
}
