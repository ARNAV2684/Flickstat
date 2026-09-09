import type { FplTrendPoint } from "@/lib/queries/fpl";

/**
 * A player's price or ownership across the season so far, in a table cell.
 *
 * NO CHART LIBRARY, AND NOT BECAUSE OF BUNDLE SIZE. Up to two hundred of these
 * render at once — two per row, a hundred rows. Recharts or Chart.js would
 * mount two hundred component trees or two hundred canvases to draw what is
 * one `<polyline>` each. This is ~40 elements of SVG per cell with no
 * JavaScript at all, and it renders on the server.
 *
 *
 * GREEN IS RISING, RED IS FALLING, AND THAT IS ALL IT MEANS.
 *
 * Deliberately NOT a judgement about whether the movement is good. A price
 * rise is good news for the manager who already owns him and bad news for the
 * one about to buy him, and this cell cannot know which of those the reader
 * is. Up/green and down/red is the convention every reader already has, and
 * loading it with an opinion would make the two charts in a row contradict
 * each other on the same player.
 *
 * COLOUR IS NEVER THE ONLY SIGNAL (WCAG 1.4.1). The line's own slope carries
 * the same information, the price column shows a signed delta chip beside it,
 * and both the `title` and the `aria-label` say the direction in words. A
 * reader who cannot distinguish the two hues loses nothing.
 *
 * The three tokens are the house result colours — `--color-result-win/draw/
 * loss` already mean good/neutral/bad on this site, and are the same three the
 * fixture-difficulty wash uses. A fourth green would be a fourth green.
 */

/** The cell's drawing box. Viewport units, not pixels — see `viewBox`. */
const W = 64;
const H = 22;
/** Keeps the stroke and the end dot off the edges at the extremes. */
const PAD_Y = 3;

export type TrendKind = "price" | "ownership";

/**
 * `2` because a single point is not a trend — it is a dot, and a dot in a
 * column of lines reads as a rendering failure rather than as "one gameweek of
 * history". Below this the component renders nothing at all.
 */
const MIN_POINTS = 2;

function formatValue(kind: TrendKind, value: number): string {
  if (kind === "price") return `£${value.toFixed(1)}m`;
  // Manager counts run to eight figures; nobody reads 8,431,207 in a tooltip.
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

export function FplTrendLine({
  points,
  kind,
  playerName,
}: {
  points: FplTrendPoint[];
  kind: TrendKind;
  /** For the accessible label — "Salah's price…" beats "this player's price". */
  playerName: string;
}) {
  if (!points || points.length < MIN_POINTS) return null;

  const values = points.map((p) => p.v);
  const first = values[0];
  const last = values[values.length - 1];
  const min = Math.min(...values);
  const max = Math.max(...values);

  /* A FLAT SERIES IS THE COMMON CASE FOR PRICE, not an edge case: most players
     never move. `max - min` is then 0 and every y would be NaN, so the flat
     line is drawn down the middle explicitly. Getting this wrong renders an
     empty cell for exactly the players whose price is most stable. */
  const span = max - min;
  const y = (v: number) =>
    span === 0
      ? H / 2
      : H - PAD_Y - ((v - min) / span) * (H - PAD_Y * 2);
  const x = (i: number) =>
    points.length === 1 ? W / 2 : (i / (points.length - 1)) * W;

  const path = points.map((p, i) => `${x(i)},${y(p.v)}`).join(" ");

  const direction = last > first ? "up" : last < first ? "down" : "flat";
  const stroke =
    direction === "up"
      ? "var(--color-result-win)"
      : direction === "down"
        ? "var(--color-result-loss)"
        : "var(--color-result-draw)";

  const noun = kind === "price" ? "Price" : "Ownership";
  const verb =
    direction === "up" ? "risen" : direction === "down" ? "fallen" : "held";
  const label =
    `${noun} for ${playerName} has ${verb} from ` +
    `${formatValue(kind, first)} to ${formatValue(kind, last)} ` +
    `between gameweek ${points[0].e} and gameweek ${points[points.length - 1].e}`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      role="img"
      aria-label={label}
      // Both, and not only aria-label: the title is what a sighted reader gets
      // on hover, and it is the only place the actual figures appear.
      className="block overflow-visible"
      preserveAspectRatio="none"
    >
      <title>{label}</title>

      {/* The fill reads as volume, so it is drawn only where there is a real
          span to fill. Under a flat line it would be a coloured bar claiming a
          shape the data does not have. */}
      {span > 0 && (
        <polygon
          points={`0,${H} ${path} ${W},${H}`}
          fill={stroke}
          opacity={0.12}
        />
      )}

      <polyline
        points={path}
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        // `preserveAspectRatio="none"` stretches the coordinate system to the
        // cell, which would squash the stroke with it. This keeps 1.5px at
        // 1.5px whatever the cell does.
        vectorEffect="non-scaling-stroke"
      />

      {/* Where he is NOW. Without it the eye has to work out which end is the
          present, and a line read backwards says the opposite of the truth. */}
      <circle cx={x(points.length - 1)} cy={y(last)} r={1.8} fill={stroke} />
    </svg>
  );
}
