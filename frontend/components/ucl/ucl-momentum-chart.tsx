import type { UclTeam } from "@/types/ucl";
import { pickTeamColours } from "@/lib/utils/ucl-colours";

/** BSD's per-minute pressure index. v > 0 = home pressure, v < 0
 *  = away. Render as a divergent area chart on a 90-min x-axis,
 *  with a centre line at v=0. Pure SVG — server-rendered. */

interface Props {
  momentum: { m: number; v: number }[] | null;
  homeTeam: UclTeam;
  awayTeam: UclTeam;
}

const W = 1000, H = 200, PAD_X = 16, PAD_Y = 14;

export function UclMomentumChart({ momentum, homeTeam, awayTeam }: Props) {
  if (!momentum || momentum.length === 0) return null;

  const xs = momentum.map((p) => p.m);
  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  const vMax = Math.max(50, ...momentum.map((p) => Math.abs(p.v)));

  const xScale = (m: number) => PAD_X + ((m - xMin) / Math.max(0.001, xMax - xMin)) * (W - 2 * PAD_X);
  const yScale = (v: number) => H / 2 - (v / vMax) * (H / 2 - PAD_Y);

  const { home: hc, away: ac } = pickTeamColours(homeTeam, awayTeam);

  // Build an area path that fills toward the centre line.
  const makeArea = (sign: 1 | -1) => {
    const pts = momentum.map((p) => {
      const v = sign === 1 ? Math.max(0, p.v) : Math.min(0, p.v);
      return `${xScale(p.m)},${yScale(v)}`;
    });
    return `M${PAD_X},${H / 2} L${pts.join(" L")} L${W - PAD_X},${H / 2} Z`;
  };

  return (
    <div className="rounded-xl bg-text-primary/[0.04] backdrop-blur-md ring-1 ring-text-primary/10 overflow-hidden">
      <div className="flex items-center justify-between border-b border-text-primary/10 px-4 py-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-text-primary/60">Momentum</h3>
        <div className="flex items-center gap-3 text-[11px] text-text-primary/55">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: hc }} aria-hidden />
            {homeTeam.short_name ?? homeTeam.name}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: ac }} aria-hidden />
            {awayTeam.short_name ?? awayTeam.name}
          </span>
        </div>
      </div>
      <div className="px-3 py-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Momentum chart">
          {/* Centre line */}
          <line x1={PAD_X} y1={H / 2} x2={W - PAD_X} y2={H / 2} stroke="rgba(var(--fs-ink-rgb),0.18)" strokeWidth={1} />
          {/* Half-time marker */}
          {xMax >= 45 && (
            <line x1={xScale(45)} y1={PAD_Y} x2={xScale(45)} y2={H - PAD_Y}
                  stroke="rgba(var(--fs-ink-rgb),0.12)" strokeWidth={1} strokeDasharray="4 4" />
          )}
          {/* Areas */}
          <path d={makeArea(1)}  fill={hc} opacity={0.55} />
          <path d={makeArea(-1)} fill={ac} opacity={0.55} />
          {/* Axis labels */}
          <text x={PAD_X} y={H - 2} fill="rgba(var(--fs-ink-rgb),0.45)" fontSize={11}>0&apos;</text>
          <text x={xScale(45)} y={H - 2} fill="rgba(var(--fs-ink-rgb),0.45)" fontSize={11}>45&apos;</text>
          <text x={W - PAD_X} y={H - 2} fill="rgba(var(--fs-ink-rgb),0.45)" fontSize={11} textAnchor="end">{Math.round(xMax)}&apos;</text>
        </svg>
      </div>
    </div>
  );
}
