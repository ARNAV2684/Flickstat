/**
 * Pre-kickoff empty states for the per-match visualisations. These are the
 * same maps we ship for the EPL (shot/pass/heat/defensive); for the WC they
 * populate once the tournament's match events are ingested (~June 11). Until
 * then we show a clear "coming" state per the handoff's graceful-degradation
 * rule rather than hiding them.
 */

const MAPS = [
  { title: "Shot Map", desc: "Every shot, placement and xG" },
  { title: "Pass Map", desc: "Passes, key passes and progression" },
  { title: "Heatmap", desc: "Where they influence the pitch" },
  { title: "Defensive Actions", desc: "Tackles, interceptions, recoveries" },
];

export function WcMapsPlaceholder({ nation }: { nation: string | null }) {
  const who = nation ? `${nation}'s` : "the";

  return (
    <section>
      <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25 mb-3">
        Match analysis
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {MAPS.map((m) => (
          <div
            key={m.title}
            className="rounded-[var(--radius-card)] border border-dashed border-text-primary/[0.1] bg-text-primary/[0.012] p-5 text-center"
          >
            <p className="text-[14px] font-semibold text-text-primary/70">{m.title}</p>
            <p className="mt-1 text-[12px] text-text-primary/35">{m.desc}</p>
            <p className="mt-3 font-mono text-[11px] uppercase tracking-wide text-text-primary/30">
              Available once {who} matches kick off
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
