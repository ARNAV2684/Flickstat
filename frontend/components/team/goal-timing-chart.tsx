"use client";

interface GoalBand {
  band: string;
  goals_for: number;
  goals_against: number;
}

interface Props {
  bands: GoalBand[];
  teamName: string;
  teamColour: string | null;
  /** Season this panel is showing, e.g. "2026/27". */
  seasonLabel?: string;
}

export function GoalTimingChart({ bands, teamName, teamColour, seasonLabel = "2025/26" }: Props) {
  const colour = teamColour ?? "#DA291C";

  if (!bands || bands.length === 0) return null;

  const maxGoals = Math.max(...bands.map((b) => Math.max(b.goals_for, b.goals_against)), 1);
  const totalFor = bands.reduce((s, b) => s + b.goals_for, 0);
  const peakBand = bands.reduce((best, b) => (b.goals_for > best.goals_for ? b : best), bands[0]);

  return (
    <div className="bg-[#0a0a0f] rounded-2xl border border-white/[0.04] overflow-hidden relative">
      {/* Ambient glow */}
      <div
        className="absolute -top-[50px] -right-[30px] w-[180px] h-[180px] rounded-full pointer-events-none"
        style={{ background: `radial-gradient(circle, ${colour}0A 0%, transparent 70%)` }}
      />
      {/* Bottom accent line */}
      <div
        className="absolute bottom-0 left-0 right-0 h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${colour}33, transparent)` }}
      />

      <div className="relative z-[1] px-5 pt-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35 mb-1.5">
          Goal Timing · {seasonLabel}
        </p>
        <div className="flex justify-between items-start mb-3.5">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight leading-tight">
              When {teamName.split(" ")[0]}
              <br />
              Score
            </h3>
            <p className="text-[10px] text-white/[0.45] font-medium mt-0.5">
              Goals per 15-minute band · All competitions
            </p>
          </div>
          <div className="flex gap-3 pt-0.5">
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px]">{totalFor}</p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">Total</p>
            </div>
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px]">{peakBand.band}</p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">Peak</p>
            </div>
          </div>
        </div>
      </div>

      {/* Divider */}
      <div className="w-[45px] h-px ml-5 mb-3" style={{ background: `linear-gradient(90deg, ${colour}25, transparent)` }} />

      {/* Bar chart */}
      <div className="flex items-end gap-1 px-5 pb-1.5 h-[140px] relative z-[1]">
        {bands.map((b) => {
          const isPeak = b.goals_for === peakBand.goals_for && b.goals_for > 0;
          const h = (b.goals_for / maxGoals) * 100;
          return (
            <div key={b.band} className="flex-1 flex flex-col items-center gap-1">
              <span className="font-mono font-bold text-[10px] text-white/65">{b.goals_for}</span>
              <div
                className="w-full rounded-t transition-all duration-500"
                style={{
                  height: `${Math.max(h, 4)}px`,
                  background: colour,
                  opacity: isPeak ? 0.7 : 0.3,
                  boxShadow: isPeak ? `0 0 16px ${colour}44` : "none",
                }}
              />
              <span className="font-mono font-semibold text-[8.5px] text-white/40 tracking-wider mt-1">
                {b.band}
              </span>
            </div>
          );
        })}
      </div>
      {/* Bottom spacer bumped h-4 → h-14 (56px) so the Shareable share
          button (right) and watermark (left) have clear space below the
          final timing band, no overlap with the tallest band's bar. */}
      <div className="h-14" />
    </div>
  );
}
