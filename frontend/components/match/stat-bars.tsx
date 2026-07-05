import Image from "next/image";
import type { MatchTeamStats } from "@/types/match";

interface Props {
  stats: MatchTeamStats;
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
  /** "full" = all 12 rows (Stats tab). "compact" = 6 essentials (Summary tab). */
  variant?: "full" | "compact";
}

interface StatRow {
  label: string;
  home: number;
  away: number;
  /** If true, display values with one decimal + "%" */
  isPercent?: boolean;
}

/** The 6 stats every fan checks first — used by the compact Summary-tab variant. */
const COMPACT_LABELS = new Set([
  "Possession",
  "Total Shots",
  "Shots on Target",
  "Pass Accuracy",
  "Corners",
  "Fouls",
]);

function buildRows(s: MatchTeamStats, variant: "full" | "compact"): StatRow[] {
  const all: StatRow[] = [
    { label: "Possession", home: s.possession_home, away: s.possession_away, isPercent: true },
    { label: "Total Shots", home: s.shots_home, away: s.shots_away },
    { label: "Shots on Target", home: s.shots_on_target_home, away: s.shots_on_target_away },
    { label: "Passes", home: s.passes_home, away: s.passes_away },
    { label: "Pass Accuracy", home: s.pass_accuracy_home, away: s.pass_accuracy_away, isPercent: true },
    { label: "Key Passes", home: s.key_passes_home, away: s.key_passes_away },
    { label: "Corners", home: s.corners_home, away: s.corners_away },
    { label: "Tackles", home: s.tackles_home, away: s.tackles_away },
    { label: "Interceptions", home: s.interceptions_home, away: s.interceptions_away },
    { label: "Fouls", home: s.fouls_home, away: s.fouls_away },
    { label: "Aerials Won", home: s.aerials_won_home, away: s.aerials_won_away },
    { label: "Clearances", home: s.clearances_home, away: s.clearances_away },
  ];
  if (variant === "compact") return all.filter((r) => COMPACT_LABELS.has(r.label));
  return all;
}

function formatVal(val: number | null | undefined, isPercent?: boolean): string {
  if (val == null) return "—";
  if (isPercent) return `${val.toFixed(1)}%`;
  return String(val);
}

export function StatBars({
  stats,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
  variant = "full",
}: Props) {
  const rows = buildRows(stats, variant);
  const heading = variant === "compact" ? "Key Stats" : "Match Stats";

  return (
    // pb-16 reserves a 64px strip at the bottom for the Shareable share
    // button (right) and capture-only watermark (left). StatBars ends with
    // a solid horizontal bar flush to the content edge, so the default
    // pb-12 (48px) felt cramped here — extra space disambiguates the last
    // stat row from the share affordance below.
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-4 pb-16 relative overflow-hidden">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35 mb-4 relative">
        {heading}
      </p>

      {/* Team badges header */}
      <div className="flex items-center justify-between mb-4">
        {homeBadge ? (
          <Image src={homeBadge} alt={homeTeam} width={24} height={24} className="object-contain" unoptimized crossOrigin="anonymous" />
        ) : (
          <span className="text-[10px] font-medium" style={{ color: `${homeColour}CC` }}>
            {homeTeam}
          </span>
        )}
        {awayBadge ? (
          <Image src={awayBadge} alt={awayTeam} width={24} height={24} className="object-contain" unoptimized crossOrigin="anonymous" />
        ) : (
          <span className="text-[10px] font-medium" style={{ color: `${awayColour}CC` }}>
            {awayTeam}
          </span>
        )}
      </div>

      {/* Stat rows */}
      <div className="flex flex-col gap-3">
        {rows.map((row) => {
          const h = row.home ?? 0;
          const a = row.away ?? 0;
          const total = h + a || 1;
          const homePct = (h / total) * 100;
          const homeHigher = h > a;
          const awayHigher = a > h;

          return (
            <div key={row.label}>
              {/* Values + label */}
              <div className="flex items-center justify-between mb-1">
                <span
                  className={`font-mono text-[12px] ${
                    homeHigher ? "text-text-primary/70 font-bold" : "text-text-primary/35"
                  }`}
                >
                  {formatVal(row.home, row.isPercent)}
                </span>
                <span className="text-[10px] text-text-primary/50 font-semibold uppercase tracking-wide">
                  {row.label}
                </span>
                <span
                  className={`font-mono text-[12px] ${
                    awayHigher ? "text-text-primary/70 font-bold" : "text-text-primary/35"
                  }`}
                >
                  {formatVal(row.away, row.isPercent)}
                </span>
              </div>

              {/* Bar */}
              <div className="flex h-[5px] rounded-full overflow-hidden bg-text-primary/[0.04] gap-[1px]">
                <div
                  className="rounded-full transition-all duration-500"
                  style={{
                    width: `${homePct}%`,
                    background: homeHigher ? `${homeColour}AA` : `${homeColour}40`,
                  }}
                />
                <div
                  className="rounded-full transition-all duration-500"
                  style={{
                    width: `${100 - homePct}%`,
                    background: awayHigher ? `${awayColour}AA` : `${awayColour}40`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
