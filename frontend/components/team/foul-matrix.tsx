"use client";

interface FoulRow {
  team_name: string;
  fouls: number;
  avg_x: number;
  badge_url: string | null;
}

interface Props {
  data: FoulRow[];
  currentTeamName: string;
  teamColour: string | null;
  /**
   * What this scatter is actually showing. Both were hardcoded to
   * "2025/26" and "Every EPL team" while the panel plotted whichever
   * competition-season the page had resolved — so a La Liga page carried
   * an EPL caption, and both leagues were labelled last season.
   */
  seasonLabel?: string;
  competitionName?: string;
}

const SHORT_NAMES: Record<string, string> = {
  "Manchester United": "Man Utd",
  "Manchester City": "Man City",
  "AFC Bournemouth": "Bournemouth",
  "Wolverhampton Wanderers": "Wolves",
  "Brighton & Hove Albion": "Brighton",
  "Nottingham Forest": "Nott Forest",
  "Tottenham Hotspur": "Spurs",
  "Newcastle United": "Newcastle",
  "West Ham United": "West Ham",
};

function shortName(name: string): string {
  return SHORT_NAMES[name] ?? name;
}

export function FoulMatrix({
  data,
  currentTeamName,
  teamColour,
  seasonLabel = "2025/26",
  competitionName = "EPL",
}: Props) {
  const colour = teamColour ?? "#DA291C";

  if (!data || data.length === 0) return null;

  // Chart dimensions
  const W = 340, H = 280;
  const PL = 40, PR = 30, PT = 15, PB = 35;
  const pW = W - PL - PR;
  const pH = H - PT - PB;

  const fouls = data.map((d) => d.fouls);
  const heights = data.map((d) => d.avg_x);
  const minF = Math.min(...fouls) - 20;
  const maxF = Math.max(...fouls) + 20;
  const minH = Math.min(...heights) - 1;
  const maxH = Math.max(...heights) + 1;

  const sx = (h: number) => PL + ((h - minH) / (maxH - minH)) * pW;
  const sy = (f: number) => PT + pH - ((f - minF) / (maxF - minF)) * pH;

  // Tick values
  const fMid = Math.round((minF + maxF) / 2 / 50) * 50;
  const hMid = Math.round((minH + maxH) / 2);

  return (
    <div className="bg-[#0a0a0f] rounded-2xl border border-white/[0.04] overflow-hidden relative">
      <div
        className="absolute -top-[50px] -right-[30px] w-[180px] h-[180px] rounded-full pointer-events-none"
        style={{ background: `radial-gradient(circle, ${colour}0A 0%, transparent 70%)` }}
      />
      <div
        className="absolute bottom-0 left-0 right-0 h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${colour}33, transparent)` }}
      />

      <div className="relative z-[1] px-5 pt-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35 mb-1.5">
          Foul Character Matrix · {seasonLabel}
        </p>
        <div className="mb-3.5">
          <h3 className="text-lg font-extrabold tracking-tight leading-tight">Foul DNA</h3>
          <p className="text-[10px] text-white/[0.45] font-medium mt-0.5">
            Volume vs height · Every {competitionName} team
          </p>
        </div>
      </div>

      <div className="w-[45px] h-px ml-5 mb-3" style={{ background: `linear-gradient(90deg, ${colour}25, transparent)` }} />

      <div className="mx-2.5 rounded-[10px] overflow-hidden relative bg-white/[0.015] border border-white/[0.04] mb-0">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full block relative z-[2]">
          <defs>
            <filter id="foulDotGlow">
              <feGaussianBlur stdDeviation="3" />
            </filter>
          </defs>

          {/* Axes */}
          <line x1={PL} y1={PT} x2={PL} y2={PT + pH} stroke="rgba(255,255,255,0.06)" strokeWidth="0.5" />
          <line x1={PL} y1={PT + pH} x2={PL + pW} y2={PT + pH} stroke="rgba(255,255,255,0.06)" strokeWidth="0.5" />

          {/* Grid lines */}
          {[0.25, 0.5, 0.75].map((t) => (
            <g key={t}>
              <line x1={PL} y1={PT + pH * (1 - t)} x2={PL + pW} y2={PT + pH * (1 - t)} stroke="rgba(255,255,255,0.025)" strokeWidth="0.4" strokeDasharray="3 3" />
              <line x1={PL + pW * t} y1={PT} x2={PL + pW * t} y2={PT + pH} stroke="rgba(255,255,255,0.025)" strokeWidth="0.4" strokeDasharray="3 3" />
            </g>
          ))}

          {/* Axis labels */}
          <text x={PL + pW / 2} y={H - 4} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="700" fill="rgba(255,255,255,0.32)" letterSpacing="1">
            AVG FOUL HEIGHT (x)
          </text>
          <text x="9" y={PT + pH / 2} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="700" fill="rgba(255,255,255,0.32)" letterSpacing="1" transform={`rotate(-90 9 ${PT + pH / 2})`}>
            FOUL VOLUME
          </text>

          {/* Tick labels */}
          <text x={PL - 4} y={sy(fMid) + 3} textAnchor="end" fontFamily="monospace" fontSize="8" fontWeight="600" fill="rgba(255,255,255,0.3)">
            {fMid}
          </text>
          <text x={sx(hMid)} y={PT + pH + 14} textAnchor="middle" fontFamily="monospace" fontSize="8" fontWeight="600" fill="rgba(255,255,255,0.3)">
            {hMid}
          </text>

          {/* Data points */}
          {data.map((d) => {
            const cx = sx(d.avg_x);
            const cy = sy(d.fouls);
            const isCurrent = d.team_name === currentTeamName;
            return (
              <g key={d.team_name}>
                {isCurrent && (
                  <circle cx={cx} cy={cy} r="12" fill={colour} opacity="0.15" filter="url(#foulDotGlow)" />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isCurrent ? 5 : 3.5}
                  fill={isCurrent ? colour : "rgba(255,255,255,0.15)"}
                  opacity={isCurrent ? 0.8 : 0.5}
                />
                <text
                  x={cx}
                  y={cy - (isCurrent ? 9 : 7)}
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize={isCurrent ? "9" : "7.5"}
                  fontWeight={isCurrent ? "700" : "600"}
                  fill={isCurrent ? colour : "rgba(255,255,255,0.5)"}
                  opacity={isCurrent ? 0.95 : 1}
                >
                  {shortName(d.team_name)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Axis legend ── py-3 → pt-3 pb-12 reserves a 48px strip below
          for the Shareable share button (right) and watermark (left). */}
      <div className="flex flex-wrap gap-x-3.5 gap-y-1 px-5 pt-3 pb-12 font-mono font-semibold text-[9px] text-white/[0.4]">
        <span>← Fouls deep</span>
        <span>Fouls high →</span>
        <span>↑ More fouls</span>
        <span>↓ Fewer</span>
      </div>
    </div>
  );
}
