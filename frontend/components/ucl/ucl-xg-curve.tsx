import type { UclTeam } from "@/types/ucl";
import { pickTeamColours } from "@/lib/utils/ucl-colours";

/** Cumulative xG over the match, both sides — step chart so each
 *  jump represents a shot. End values are the team xG totals. */

interface Props {
  data: { m: number; cum_home: number; cum_away: number }[] | null;
  homeTeam: UclTeam;
  awayTeam: UclTeam;
}

const W = 1000, H = 240, PAD_L = 36, PAD_R = 16, PAD_T = 14, PAD_B = 26;

export function UclXgCurve({ data, homeTeam, awayTeam }: Props) {
  if (!data || data.length === 0) return null;

  const xMax = Math.max(90, ...data.map((d) => d.m));
  const yMax = Math.max(0.5, ...data.flatMap((d) => [d.cum_home, d.cum_away]));
  const xScale = (m: number) => PAD_L + (m / xMax) * (W - PAD_L - PAD_R);
  const yScale = (v: number) => H - PAD_B - (v / yMax) * (H - PAD_T - PAD_B);

  const stepPath = (key: "cum_home" | "cum_away") => {
    let d = `M${xScale(0)},${yScale(0)}`;
    let prev = 0;
    for (const p of data) {
      d += ` L${xScale(p.m)},${yScale(prev)} L${xScale(p.m)},${yScale(p[key])}`;
      prev = p[key];
    }
    d += ` L${xScale(xMax)},${yScale(prev)}`;
    return d;
  };

  const { home: hc, away: ac } = pickTeamColours(homeTeam, awayTeam);
  const finalHome = data[data.length - 1].cum_home;
  const finalAway = data[data.length - 1].cum_away;

  // Y gridlines at 0.5 increments.
  const gridY: number[] = [];
  for (let v = 0; v <= yMax + 0.001; v += 0.5) gridY.push(v);

  return (
    <div className="rounded-xl bg-text-primary/[0.04] backdrop-blur-md ring-1 ring-text-primary/10 overflow-hidden">
      <div className="flex items-center justify-between border-b border-text-primary/10 px-4 py-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-text-primary/60">xG curve</h3>
        <div className="flex items-center gap-4 text-[11px] tabular-nums text-text-primary/65">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: hc }} aria-hidden />
            {homeTeam.short_name ?? homeTeam.name}
            <span className="ml-1 text-text-primary">{finalHome.toFixed(2)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: ac }} aria-hidden />
            {awayTeam.short_name ?? awayTeam.name}
            <span className="ml-1 text-text-primary">{finalAway.toFixed(2)}</span>
          </span>
        </div>
      </div>
      <div className="px-3 py-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="xG curve">
          {gridY.map((v) => (
            <g key={v}>
              <line x1={PAD_L} y1={yScale(v)} x2={W - PAD_R} y2={yScale(v)} stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth={1} />
              <text x={PAD_L - 6} y={yScale(v) + 3} fill="rgba(var(--fs-ink-rgb),0.4)" fontSize={10} textAnchor="end">{v.toFixed(1)}</text>
            </g>
          ))}
          {[0, 15, 30, 45, 60, 75, 90].filter((m) => m <= xMax).map((m) => (
            <g key={m}>
              <line x1={xScale(m)} y1={PAD_T} x2={xScale(m)} y2={H - PAD_B} stroke="rgba(var(--fs-ink-rgb),0.05)" strokeWidth={1} />
              <text x={xScale(m)} y={H - 8} fill="rgba(var(--fs-ink-rgb),0.4)" fontSize={10} textAnchor="middle">{m}&apos;</text>
            </g>
          ))}
          <path d={stepPath("cum_home")} stroke={hc} strokeWidth={2.5} fill="none" />
          <path d={stepPath("cum_away")} stroke={ac} strokeWidth={2.5} fill="none" />
        </svg>
      </div>
    </div>
  );
}
