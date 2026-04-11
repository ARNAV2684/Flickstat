import type {
  DerivedPlayerStats,
  PlayerEventStats,
  PositionCategory,
  RadarData,
} from "@/types/player";

/* ═══════════════════════════════════════════════════════════
   TYPES
   ═══════════════════════════════════════════════════════════ */
interface StatRow {
  label: string;
  value: string;
  /**
   * Key into the merged percentile map (radarData.full + .percentiles).
   * When present and a percentile exists, a percentile bar is rendered.
   */
  percentileKey?: string;
}

type SectionTitle = "Output (per 90)" | "Efficiency" | "Season";

interface StatSection {
  title: SectionTitle;
  rows: StatRow[];
}

interface AdvancedStatsProps {
  stats: DerivedPlayerStats;
  positionCategory: PositionCategory;
  eventStats: PlayerEventStats | null;
  minutes: number | null;
  radarData: RadarData | null;
  teamColour: string | null;
}

/* ═══════════════════════════════════════════════════════════
   FORMATTERS
   ═══════════════════════════════════════════════════════════ */
function pct(num: number, den: number): string {
  if (den === 0) return "—";
  return `${((num / den) * 100).toFixed(1)}%`;
}

/**
 * Per-90 normalisation. Returns "—" if minutes is null, 0, or negative.
 * Unlike per-game, this normalises to exactly 90 minutes so sub cameos
 * don't distort the rate. Industry standard (FBref, StatsBomb, Opta).
 */
function perNinety(value: number, minutes: number | null): string {
  if (!minutes || minutes <= 0) return "—";
  return (value / (minutes / 90)).toFixed(2);
}

function signedOne(value: number | null): string {
  if (value == null) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
}

/* ═══════════════════════════════════════════════════════════
   SECTION BUILDERS — one function per position category
   ═══════════════════════════════════════════════════════════ */

function forwardSections(
  stats: DerivedPlayerStats,
  ev: PlayerEventStats | null,
  minutes: number | null,
): StatSection[] {
  const output: StatRow[] = [
    {
      label: "Goals",
      value: stats.goalsPerNinety?.toFixed(2) ?? "—",
      percentileKey: "goals",
    },
    {
      label: "Assists",
      value: stats.assistsPerNinety?.toFixed(2) ?? "—",
      percentileKey: "assists",
    },
  ];
  if (ev) {
    output.push(
      {
        label: "Shots",
        value: perNinety(ev.total_shots_event, minutes),
        percentileKey: "shots",
      },
      {
        label: "Key passes",
        value: perNinety(ev.key_passes_event, minutes),
        percentileKey: "key_passes",
      },
      {
        label: "Prog. passes",
        value: perNinety(ev.progressive_passes, minutes),
        percentileKey: "prog_passes",
      },
    );
  }

  const efficiency: StatRow[] = [
    {
      label: "Shot accuracy",
      value:
        stats.shotAccuracy != null ? `${stats.shotAccuracy.toFixed(1)}%` : "—",
    },
    {
      label: "Conversion rate",
      value:
        stats.conversionRate != null
          ? `${stats.conversionRate.toFixed(1)}%`
          : "—",
    },
    {
      label: "xG per shot",
      value: stats.xgPerShot?.toFixed(2) ?? "—",
    },
  ];
  if (ev) {
    efficiency.push({
      label: "Take-on success",
      value: pct(ev.successful_take_ons, ev.total_take_ons),
      // No percentileKey — our percentiles are volume-based (take_ons attempted),
      // not rate-based. Mapping to "take_ons" would misleadingly show volume
      // percentile next to a success rate. Leave bare.
    });
  }

  const season: StatRow[] = [
    {
      label: "xG difference",
      value: signedOne(stats.xgDifference),
    },
    {
      label: "Minutes per goal",
      value:
        stats.minutesPerGoal != null
          ? Math.round(stats.minutesPerGoal).toString()
          : "—",
    },
  ];

  return [
    { title: "Output (per 90)", rows: output },
    { title: "Efficiency", rows: efficiency },
    { title: "Season", rows: season },
  ];
}

function midfielderSections(
  stats: DerivedPlayerStats,
  ev: PlayerEventStats | null,
  minutes: number | null,
): StatSection[] {
  const output: StatRow[] = [
    {
      label: "Goals",
      value: stats.goalsPerNinety?.toFixed(2) ?? "—",
      percentileKey: "goals",
    },
    {
      label: "Assists",
      value: stats.assistsPerNinety?.toFixed(2) ?? "—",
      percentileKey: "assists",
    },
  ];
  if (ev) {
    output.push(
      {
        label: "Key passes",
        value: perNinety(ev.key_passes_event, minutes),
        percentileKey: "key_passes",
      },
      {
        label: "Prog. passes",
        value: perNinety(ev.progressive_passes, minutes),
        percentileKey: "prog_passes",
      },
      {
        label: "Tackles",
        value: perNinety(ev.total_tackles, minutes),
        percentileKey: "tackles",
      },
      {
        label: "Interceptions",
        value: perNinety(ev.interceptions, minutes),
        percentileKey: "interceptions",
      },
      {
        label: "Recoveries",
        value: perNinety(ev.ball_recoveries, minutes),
        percentileKey: "recoveries",
      },
    );
  }

  const efficiency: StatRow[] = [];
  if (ev) {
    efficiency.push(
      // No percentileKey on any rate row — we only have volume percentiles,
      // not rate percentiles. See forwardSections for full rationale.
      {
        label: "Pass accuracy",
        value: pct(ev.successful_passes, ev.total_passes),
      },
      {
        label: "Take-on success",
        value: pct(ev.successful_take_ons, ev.total_take_ons),
      },
      {
        label: "Tackle success",
        value: pct(ev.successful_tackles, ev.total_tackles),
      },
    );
  }
  if (stats.conversionRate != null) {
    efficiency.push({
      label: "Conversion rate",
      value: `${stats.conversionRate.toFixed(1)}%`,
    });
  }

  const season: StatRow[] = [
    { label: "xG difference", value: signedOne(stats.xgDifference) },
  ];

  return [
    { title: "Output (per 90)", rows: output },
    { title: "Efficiency", rows: efficiency },
    { title: "Season", rows: season },
  ];
}

function defenderSections(
  stats: DerivedPlayerStats,
  ev: PlayerEventStats | null,
  minutes: number | null,
): StatSection[] {
  const output: StatRow[] = [];
  if (ev) {
    output.push(
      {
        label: "Clearances",
        value: perNinety(ev.clearances, minutes),
        percentileKey: "clearances",
      },
      {
        label: "Interceptions",
        value: perNinety(ev.interceptions, minutes),
        percentileKey: "interceptions",
      },
      {
        label: "Tackles",
        value: perNinety(ev.total_tackles, minutes),
        percentileKey: "tackles",
      },
      {
        label: "Recoveries",
        value: perNinety(ev.ball_recoveries, minutes),
        percentileKey: "recoveries",
      },
      {
        label: "Prog. passes",
        value: perNinety(ev.progressive_passes, minutes),
        percentileKey: "prog_passes",
      },
      {
        label: "Key passes",
        value: perNinety(ev.key_passes_event, minutes),
        percentileKey: "key_passes",
      },
    );
  }
  output.push(
    {
      label: "Goals",
      value: stats.goalsPerNinety?.toFixed(2) ?? "—",
      percentileKey: "goals",
    },
    {
      label: "Assists",
      value: stats.assistsPerNinety?.toFixed(2) ?? "—",
      percentileKey: "assists",
    },
  );

  const efficiency: StatRow[] = [];
  if (ev) {
    efficiency.push(
      // No percentileKey on rate rows — our percentiles are volume-based
      // (aerials contested, passes attempted). Mapping them would misleadingly
      // show volume rank next to a success rate. See forwardSections.
      {
        label: "Aerial win rate",
        value: pct(ev.successful_aerials, ev.total_aerials),
      },
      {
        label: "Tackle success",
        value: pct(ev.successful_tackles, ev.total_tackles),
      },
      {
        label: "Pass accuracy",
        value: pct(ev.successful_passes, ev.total_passes),
      },
    );
  }

  return [
    { title: "Output (per 90)", rows: output },
    { title: "Efficiency", rows: efficiency },
  ];
}

function goalkeeperSections(
  ev: PlayerEventStats | null,
  minutes: number | null,
): StatSection[] {
  if (!ev) return [];

  const output: StatRow[] = [
    {
      label: "Saves",
      value: perNinety(ev.saves, minutes),
      percentileKey: "saves",
    },
    {
      label: "Claims",
      value: perNinety(ev.claims, minutes),
      percentileKey: "claims",
    },
    {
      label: "Sweeper actions",
      value: perNinety(ev.keeper_sweeper, minutes),
      percentileKey: "sweeper",
    },
    {
      label: "Prog. passes",
      value: perNinety(ev.progressive_passes, minutes),
      percentileKey: "prog_passes",
    },
  ];

  const efficiency: StatRow[] = [
    {
      // No percentileKey — "passes" percentile is pass VOLUME, not accuracy.
      label: "Distribution accuracy",
      value: pct(ev.successful_passes, ev.total_passes),
    },
  ];

  const season: StatRow[] = [
    { label: "Total saves", value: String(ev.saves) },
    { label: "Punches", value: String(ev.punches) },
    { label: "Pickups", value: String(ev.keeper_pickups) },
  ];

  return [
    { title: "Output (per 90)", rows: output },
    { title: "Efficiency", rows: efficiency },
    { title: "Season", rows: season },
  ];
}

/* ═══════════════════════════════════════════════════════════
   PERCENTILE BAR — subtle, mirrors radar chart colour grammar
   ═══════════════════════════════════════════════════════════ */
function PercentileBar({
  pct,
  teamColour,
}: {
  pct: number;
  teamColour: string;
}) {
  const value = Math.max(0, Math.min(100, Math.round(pct)));

  // Colour grammar matches the radar chart:
  //   ≥ 80 → team colour tinted teal (elite)
  //   50-80 → neutral white
  //   < 50 → muted red
  let barColour: string;
  if (value >= 80) barColour = teamColour;
  else if (value >= 50) barColour = "rgba(255,255,255,0.55)";
  else barColour = "rgba(194,96,90,0.75)";

  return (
    <div className="flex items-center gap-2 shrink-0">
      <div
        className="w-[60px] h-[3px] rounded-full overflow-hidden"
        style={{ background: "rgba(255,255,255,0.06)" }}
      >
        <div
          className="h-full rounded-full"
          style={{
            width: `${value}%`,
            background: barColour,
            transition: "width 0.4s ease, background 0.4s ease",
          }}
        />
      </div>
      <span className="text-[10px] font-mono text-white/35 tabular-nums w-[22px] text-right whitespace-nowrap">
        {value}
      </span>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */
export function AdvancedStats({
  stats,
  positionCategory,
  eventStats,
  minutes,
  radarData,
  teamColour,
}: AdvancedStatsProps) {
  // Build sections per position
  let sections: StatSection[];
  switch (positionCategory) {
    case "Forward":
      sections = forwardSections(stats, eventStats, minutes);
      break;
    case "Midfielder":
      sections = midfielderSections(stats, eventStats, minutes);
      break;
    case "Defender":
      sections = defenderSections(stats, eventStats, minutes);
      break;
    case "Goalkeeper":
      sections = goalkeeperSections(eventStats, minutes);
      break;
  }

  // Drop missing rows, then drop now-empty sections
  sections = sections
    .map((s) => ({ ...s, rows: s.rows.filter((r) => r.value !== "—") }))
    .filter((s) => s.rows.length > 0);

  if (sections.length === 0) return null;

  // Merge outfield-wide + position-specific percentiles.
  // Position-specific wins when both exist (more meaningful context).
  const pctMap: Record<string, number> = {
    ...(radarData?.full ?? {}),
    ...(radarData?.percentiles ?? {}),
  };

  const colour = teamColour || "#ffffff";
  const sectionTitle =
    positionCategory === "Goalkeeper" ? "Goalkeeping Stats" : "Advanced Stats";

  return (
    <div>
      <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
        {sectionTitle}
      </h2>

      <div className="space-y-4">
        {sections.map((section) => (
          <div key={section.title}>
            {/* Subtle section subheading */}
            <p className="text-[9px] uppercase tracking-[0.15em] text-white/30 font-semibold mb-1.5 px-1">
              {section.title}
            </p>

            <div className="bg-bg-card rounded-[var(--radius-card)] border border-white/[0.06] divide-y divide-white/[0.04]">
              {section.rows.map((r) => {
                const percentile = r.percentileKey
                  ? pctMap[r.percentileKey]
                  : undefined;

                return (
                  <div
                    key={r.label}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <span className="text-text-secondary text-sm shrink-0">
                      {r.label}
                    </span>

                    <div className="flex items-center gap-3 min-w-0">
                      {percentile != null && (
                        <PercentileBar pct={percentile} teamColour={colour} />
                      )}
                      <span className="text-sm font-medium tabular-nums text-text-primary min-w-[52px] text-right whitespace-nowrap">
                        {r.value}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* One-line caption — matches the radar chart caption style */}
      <p className="text-center text-[10px] font-mono text-white/45 uppercase tracking-widest mt-3">
        Bars show percentile rank vs position peers · Premier League 2025/26
      </p>
    </div>
  );
}
