import type { WcSeasonForm } from "@/types/wc";

/**
 * Club-season form — current-club stats per competition, parsed from the
 * WhoScored profile. This is the player's *club* form (the WC tournament's own
 * stats arrive once matches are played). Renders nothing when there's no form
 * (minor-league players WhoScored doesn't track).
 */

function HeaderCell({ label }: { label: string }) {
  return (
    <span className="w-10 text-center font-mono text-[11px] uppercase tracking-wide text-white/30 shrink-0">
      {label}
    </span>
  );
}

function StatCell({ value, strong }: { value: string | number; strong?: boolean }) {
  return (
    <span
      className={`w-10 text-center font-mono text-[13px] shrink-0 ${
        strong ? "font-black text-white" : "text-white/55"
      }`}
    >
      {value}
    </span>
  );
}

export function WcSeasonFormTable({ form }: { form: WcSeasonForm[] }) {
  if (form.length === 0) return null;

  return (
    <section>
      <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-white/25 mb-3">
        Club season form
      </h2>

      <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden">
        <div className="flex items-center px-3 py-2.5 border-b border-white/[0.05]">
          <span className="flex-1 min-w-0 font-mono text-[11px] uppercase tracking-wide text-white/30">
            Competition
          </span>
          <HeaderCell label="Apps" />
          <HeaderCell label="G" />
          <HeaderCell label="A" />
          <HeaderCell label="Rat" />
        </div>

        <div className="divide-y divide-white/[0.04]">
          {form.map((r) => {
            const apps = `${r.appsStarted}${r.appsSub > 0 ? `(${r.appsSub})` : ""}`;
            return (
              <div key={r.competition} className="flex items-center px-3 py-3">
                <span className="flex-1 min-w-0 text-[14px] font-semibold text-white/90 truncate">
                  {r.competition}
                </span>
                <StatCell value={apps} />
                <StatCell value={r.goals} />
                <StatCell value={r.assists} />
                <StatCell
                  value={r.rating != null ? r.rating.toFixed(2) : "—"}
                  strong
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
