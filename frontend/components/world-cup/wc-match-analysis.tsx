/**
 * Pre-kickoff placeholders for the per-match analysis. These are the same
 * views we ship for the EPL/UCL — lineups, shot/pass/heat maps, momentum &
 * xG, full match stats — which populate from the WhoScored/BSD match feeds
 * once the game is played (~from June 11). Until then we show the structure
 * with clear "after kickoff" states rather than hiding it.
 */
const VIEWS = [
  { title: "Lineups", desc: "Starting XI, formations and subs" },
  { title: "Shot Map", desc: "Every shot, placement and xG" },
  { title: "Pass Network", desc: "Build-up shape and link-up play" },
  { title: "Heatmaps", desc: "Where each side controlled the pitch" },
  { title: "Momentum & xG", desc: "Pressure swings and the xG race" },
  { title: "Match Stats", desc: "Possession, shots, duels, passing" },
];

export function WcMatchAnalysis() {
  return (
    <section>
      <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-white/25 mb-3">
        Match analysis
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {VIEWS.map((v) => (
          <div
            key={v.title}
            className="rounded-[var(--radius-card)] border border-dashed border-white/[0.1] bg-white/[0.012] p-5 text-center"
          >
            <p className="text-[14px] font-semibold text-white/70">{v.title}</p>
            <p className="mt-1 text-[12px] text-white/35">{v.desc}</p>
            <p className="mt-3 font-mono text-[11px] uppercase tracking-wide text-white/30">
              Available after kickoff
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
