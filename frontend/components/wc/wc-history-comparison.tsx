import Image from "next/image";
import type { TeamPrematchProfile } from "@/lib/queries/wc/prematch";

/**
 * All-time World Cup pedigree comparison — a compact side-by-side showing each
 * team's WC titles, best finish, total appearances, and all-time W-D-L record.
 * Turns Brazil vs Norway into a story: 5x champions vs first WC since 1998.
 */

const FINISH_RANK: Record<string, number> = {
  Winner: 7,
  "Runner-up": 6,
  Third: 5,
  Fourth: 4,
  "Quarter-final": 3,
  "Round of 16": 2,
  "Round of 32": 1.5,
  "Group stage": 1,
};

function bestFinish(history: { finish: string }[]): string {
  if (history.length === 0) return "Debut";
  let best = history[0].finish;
  for (const h of history) {
    if ((FINISH_RANK[h.finish] ?? 0) > (FINISH_RANK[best] ?? 0)) best = h.finish;
  }
  return best;
}

function titles(history: { finish: string }[]): number {
  return history.filter((h) => h.finish === "Winner").length;
}

function totalRecord(history: { won: number; drawn: number; lost: number; goals_for: number; goals_against: number }[]) {
  let w = 0, d = 0, l = 0, gf = 0, ga = 0;
  for (const h of history) { w += h.won; d += h.drawn; l += h.lost; gf += h.goals_for; ga += h.goals_against; }
  return { w, d, l, gf, ga, matches: w + d + l };
}

function StatRow({ label, home, away }: { label: string; home: string; away: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-1.5">
      <span className="text-right font-mono text-[16px] font-bold tabular-nums text-text-primary/85">
        {home}
      </span>
      <span className="text-center font-mono text-[12px] uppercase tracking-wider text-text-primary/30 w-[100px]">
        {label}
      </span>
      <span className="text-left font-mono text-[16px] font-bold tabular-nums text-text-primary/85">
        {away}
      </span>
    </div>
  );
}

export function WcHistoryComparison({
  home,
  away,
  homeColour,
  awayColour,
}: {
  home: TeamPrematchProfile;
  away: TeamPrematchProfile;
  homeColour: string;
  awayColour: string;
}) {
  if (home.history.length === 0 && away.history.length === 0) return null;

  const hTitles = titles(home.history);
  const aTitles = titles(away.history);
  const hBest = bestFinish(home.history);
  const aBest = bestFinish(away.history);
  const hRecord = totalRecord(home.history);
  const aRecord = totalRecord(away.history);

  return (
    <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-5">
      <div className="pointer-events-none absolute bottom-1/2 left-0 right-1/2 top-0 rounded-tl-[var(--radius-card)] bg-gradient-to-br from-text-primary/[0.012] to-transparent" />

      <p className="relative mb-5 font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/40">
        World Cup pedigree
      </p>

      {/* Team badges as header */}
      <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-3 mb-4">
        <div className="flex items-center justify-end gap-2">
          <span className="text-[18px] font-semibold text-text-primary/70 truncate">
            {home.country_name}
          </span>
          {home.badge_url && (
            <Image src={home.badge_url} alt="" width={28} height={28} className="object-contain" />
          )}
        </div>
        <span className="font-mono text-[11px] text-text-primary/20 w-[100px] text-center">vs</span>
        <div className="flex items-center gap-2">
          {away.badge_url && (
            <Image src={away.badge_url} alt="" width={28} height={28} className="object-contain" />
          )}
          <span className="text-[18px] font-semibold text-text-primary/70 truncate">
            {away.country_name}
          </span>
        </div>
      </div>

      <div className="space-y-0.5">
        <StatRow
          label="Titles"
          home={hTitles > 0 ? `${hTitles}×` : "—"}
          away={aTitles > 0 ? `${aTitles}×` : "—"}
        />
        <StatRow label="Best finish" home={hBest} away={aBest} />
        <StatRow
          label="Appearances"
          home={`${home.history.length}`}
          away={away.history.length > 0 ? `${away.history.length}` : "Debut"}
        />
        <StatRow
          label="All-time W-D-L"
          home={`${hRecord.w}-${hRecord.d}-${hRecord.l}`}
          away={aRecord.matches > 0 ? `${aRecord.w}-${aRecord.d}-${aRecord.l}` : "—"}
        />
        <StatRow
          label="All-time GF:GA"
          home={`${hRecord.gf}:${hRecord.ga}`}
          away={aRecord.matches > 0 ? `${aRecord.gf}:${aRecord.ga}` : "—"}
        />
        <StatRow
          label="Squad value"
          home={home.squad_value > 0 ? `€${(home.squad_value / 1_000_000).toFixed(0)}m` : "—"}
          away={away.squad_value > 0 ? `€${(away.squad_value / 1_000_000).toFixed(0)}m` : "—"}
        />
      </div>
    </section>
  );
}
