import type { MatchShot } from "@/types/match";

interface Props {
  shots: MatchShot[];
  homeTeam: string;
  awayTeam: string;
  homeScore: number | null;
  awayScore: number | null;
  homeColour: string;
  awayColour: string;
}

export function XgBar({
  shots,
  homeTeam,
  awayTeam,
  homeScore,
  awayScore,
  homeColour,
  awayColour,
}: Props) {
  const homeXg = shots
    .filter((s) => s.side === "h")
    .reduce((sum, s) => sum + s.xg, 0);
  const awayXg = shots
    .filter((s) => s.side === "a")
    .reduce((sum, s) => sum + s.xg, 0);
  const totalXg = homeXg + awayXg || 1;
  const homePct = (homeXg / totalXg) * 100;

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-4 relative overflow-hidden">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      <p className="text-eyebrow text-text-primary/35 mb-3 relative">
        Expected Goals
      </p>

      {/* xG values + bar */}
      <div className="relative">
        {/* Labels row */}
        <div className="flex items-center justify-between mb-2">
          <div className="text-left">
            <span
              className="text-stat-medium"
              style={{ color: `${homeColour}CC` }}
            >
              {homeXg.toFixed(2)}
            </span>
            <span className="text-text-primary/45 text-stat-xs ml-1.5">xG</span>
          </div>
          <div className="text-right">
            <span className="text-text-primary/45 text-stat-xs mr-1.5">xG</span>
            <span
              className="text-stat-medium"
              style={{ color: `${awayColour}CC` }}
            >
              {awayXg.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Bar */}
        <div className="flex h-[6px] rounded-full overflow-hidden bg-text-primary/[0.04]">
          <div
            className="rounded-full transition-all duration-500"
            style={{
              width: `${homePct}%`,
              background: `${homeColour}AA`,
            }}
          />
          <div
            className="rounded-full transition-all duration-500"
            style={{
              width: `${100 - homePct}%`,
              background: `${awayColour}AA`,
            }}
          />
        </div>

        {/* Team names below bar */}
        <div className="flex items-center justify-between mt-2">
          <span className="text-label-small text-text-primary/55">{homeTeam}</span>
          <span className="text-label-small text-text-primary/55">{awayTeam}</span>
        </div>
      </div>
    </div>
  );
}
