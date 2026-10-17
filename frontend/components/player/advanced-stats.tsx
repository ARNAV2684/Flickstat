import type {
  DerivedPlayerStats,
  PlayerAppearanceStats,
  PlayerEventStats,
  PlayerLongBallStats,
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
  /**
   * Absolute rate as a percentage (0..100). When present and percentileKey
   * is absent, a value bar is rendered (team-colour fill, no trailing number).
   */
  valuePct?: number;
  /**
   * For Discipline card rows. When set, small chips are drawn alongside the
   * count to give the row visual character.
   */
  cardKind?: "yellow" | "red";
  cardCount?: number;
}

type SectionTitle =
  | "Output (per 90)"
  | "Efficiency"
  | "Season"
  | "Discipline";

interface StatSection {
  title: SectionTitle;
  rows: StatRow[];
}

interface AdvancedStatsProps {
  stats: DerivedPlayerStats;
  positionCategory: PositionCategory;
  eventStats: PlayerEventStats | null;
  longBalls: PlayerLongBallStats | null;
  appearanceStats: PlayerAppearanceStats | null;
  minutes: number | null;
  radarData: RadarData | null;
  teamColour: string | null;
  /** Footer caption, e.g. "La Liga 2026/27". Defaults to the EPL wording. */
  competitionLabel?: string;
}

/* ═══════════════════════════════════════════════════════════
   FORMATTERS
   ═══════════════════════════════════════════════════════════ */
/**
 * Build a complete StatRow for a percentage rate, including the numeric
 * `valuePct` so the renderer can draw a value bar. Returns a "—" row
 * with no bar when the denominator is zero.
 */
function pctRow(label: string, num: number, den: number): StatRow {
  if (den === 0) return { label, value: "—" };
  const p = (num / den) * 100;
  return { label, value: `${p.toFixed(1)}%`, valuePct: p };
}

/** Same idea as pctRow but for an already-computed percentage (or null). */
function rateRow(label: string, value: number | null): StatRow {
  if (value == null) return { label, value: "—" };
  return { label, value: `${value.toFixed(1)}%`, valuePct: value };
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
   DISCIPLINE — universal across outfield positions.
   Shows the row only if the player has any of that thing.
   ═══════════════════════════════════════════════════════════ */
function disciplineSection(ev: PlayerEventStats | null): StatSection | null {
  if (!ev) return null;
  const totalReds = ev.straight_red_cards + ev.second_yellow_cards;
  const rows: StatRow[] = [];
  if (ev.yellow_cards > 0)
    rows.push({
      label: "Yellow cards",
      value: String(ev.yellow_cards),
      cardKind: "yellow",
      cardCount: ev.yellow_cards,
    });
  if (totalReds > 0)
    rows.push({
      label: "Red cards",
      value: String(totalReds),
      cardKind: "red",
      cardCount: totalReds,
    });
  if (ev.fouls_committed > 0)
    rows.push({ label: "Fouls committed", value: String(ev.fouls_committed) });
  if (ev.fouls_won > 0)
    rows.push({ label: "Fouls won", value: String(ev.fouls_won) });
  if (ev.fouls_committed > 0) {
    // Ratio = fouls won per foul committed. >1 means drew more than gave away.
    const ratio = ev.fouls_won / ev.fouls_committed;
    rows.push({ label: "Fouls won ratio", value: ratio.toFixed(2) });
  }
  return rows.length > 0 ? { title: "Discipline", rows } : null;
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
  // Bar-less rows pushed last so percentile bars cluster at the top of the section.
  if (stats.headedShots != null) {
    output.push({
      label: "Headed shots",
      value: perNinety(stats.headedShots, minutes),
    });
  }

  const efficiency: StatRow[] = [
    rateRow("Shot accuracy", stats.shotAccuracy),
    rateRow("Conversion rate", stats.conversionRate),
    {
      label: "xG per shot",
      value: stats.xgPerShot?.toFixed(2) ?? "—",
    },
  ];
  if (stats.headedShotsOnTargetPct != null) {
    efficiency.push(rateRow("Headed SoT %", stats.headedShotsOnTargetPct));
  }
  if (ev) {
    // No percentileKey on rate rows — our percentiles are volume-based (take_ons
    // attempted), not rate-based. Showing a volume percentile next to a success
    // rate would be misleading. The value bar handles the visualisation.
    efficiency.push(pctRow("Take-on success", ev.successful_take_ons, ev.total_take_ons));
    // Threshold: ≥10 aerials. Below that one win flips the rate wildly.
    if (ev.total_aerials >= 10) {
      efficiency.push(pctRow("Aerial duels won %", ev.successful_aerials, ev.total_aerials));
    }
    if (ev.crosses_attempted >= 10) {
      efficiency.push(pctRow("Cross completion %", ev.crosses_completed, ev.crosses_attempted));
    }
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
  if (stats.penaltiesTaken != null && stats.penaltiesScored != null) {
    season.push({
      label: "Penalties scored",
      value: `${stats.penaltiesScored}/${stats.penaltiesTaken}`,
    });
  }
  if (stats.freeKickGoals != null) {
    season.push({ label: "Free-kick goals", value: String(stats.freeKickGoals) });
  }
  if (ev) {
    if (ev.poss_in_pen_area > 0)
      season.push({
        label: "Touches in opp. box",
        value: String(ev.poss_in_pen_area),
      });
    if (ev.dispossessions > 0)
      season.push({ label: "Dispossessions", value: String(ev.dispossessions) });
    // Threshold ≥5 so we don't surface "Crosses: 1" noise for non-crossers.
    if (ev.crosses_attempted >= 5)
      season.push({ label: "Crosses", value: String(ev.crosses_attempted) });
  }

  const sections: StatSection[] = [
    { title: "Output (per 90)", rows: output },
    { title: "Efficiency", rows: efficiency },
    { title: "Season", rows: season },
  ];
  const discipline = disciplineSection(ev);
  if (discipline) sections.push(discipline);
  return sections;
}

function midfielderSections(
  stats: DerivedPlayerStats,
  ev: PlayerEventStats | null,
  longBalls: PlayerLongBallStats | null,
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
    // Bar rows (have percentileKey) clustered first so all percentile bars line up.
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
      // Bar-less new rows last — no percentile data exists for them yet.
      {
        label: "Passes into box",
        value: perNinety(ev.passes_into_box, minutes),
      },
      {
        label: "Passes into final 1/3",
        value: perNinety(ev.passes_into_final_third, minutes),
      },
    );
  }
  // Headed shots/90 only when player actually heads the ball at goal.
  if (stats.headedShots != null) {
    output.push({
      label: "Headed shots",
      value: perNinety(stats.headedShots, minutes),
    });
  }

  const efficiency: StatRow[] = [];
  if (ev) {
    efficiency.push(
      pctRow("Pass accuracy", ev.successful_passes, ev.total_passes),
      pctRow("Take-on success", ev.successful_take_ons, ev.total_take_ons),
      pctRow("Tackle success", ev.successful_tackles, ev.total_tackles),
    );
    if (ev.total_aerials >= 10) {
      efficiency.push(pctRow("Aerial duels won %", ev.successful_aerials, ev.total_aerials));
    }
    // Tackles faced won % — % of times this defender stops the dribbler.
    // Denominator = Tackle attempts + Challenge events (failed-tackle from defender's perspective).
    const dribblesFaced = ev.total_tackles + ev.challenges_lost;
    if (dribblesFaced >= 5) {
      efficiency.push(pctRow("Tackles faced won %", ev.successful_tackles, dribblesFaced));
    }
    if (ev.crosses_attempted >= 10) {
      efficiency.push(pctRow("Cross completion %", ev.crosses_completed, ev.crosses_attempted));
    }
  }
  if (stats.conversionRate != null) {
    efficiency.push(rateRow("Conversion rate", stats.conversionRate));
  }
  if (stats.headedShotsOnTargetPct != null) {
    efficiency.push(rateRow("Headed SoT %", stats.headedShotsOnTargetPct));
  }
  // Long-ball completion %: pre-aggregated by getPlayerLongBallStats. Threshold ≥10
  // attempts so a single hopeful punt doesn't dominate the row.
  if (longBalls && longBalls.total_long_balls >= 10) {
    efficiency.push(
      pctRow(
        "Long-ball completion %",
        longBalls.successful_long_balls,
        longBalls.total_long_balls,
      ),
    );
  }

  const season: StatRow[] = [
    { label: "xG difference", value: signedOne(stats.xgDifference) },
  ];
  if (ev) {
    if (ev.poss_in_pen_area > 0)
      season.push({
        label: "Touches in opp. box",
        value: String(ev.poss_in_pen_area),
      });
    if (ev.dispossessions > 0)
      season.push({ label: "Dispossessions", value: String(ev.dispossessions) });
    if (ev.crosses_attempted >= 5)
      season.push({ label: "Crosses", value: String(ev.crosses_attempted) });
  }
  if (stats.penaltiesTaken != null && stats.penaltiesScored != null) {
    season.push({
      label: "Penalties scored",
      value: `${stats.penaltiesScored}/${stats.penaltiesTaken}`,
    });
  }
  if (stats.freeKickGoals != null) {
    season.push({ label: "Free-kick goals", value: String(stats.freeKickGoals) });
  }

  const sections: StatSection[] = [
    { title: "Output (per 90)", rows: output },
    { title: "Efficiency", rows: efficiency },
    { title: "Season", rows: season },
  ];
  const discipline = disciplineSection(ev);
  if (discipline) sections.push(discipline);
  return sections;
}

function defenderSections(
  stats: DerivedPlayerStats,
  ev: PlayerEventStats | null,
  app: PlayerAppearanceStats | null,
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
  // Bar-less new rows after bar rows (defender has no percentile data for these).
  if (ev) {
    output.push(
      {
        label: "Passes into final 1/3",
        value: perNinety(ev.passes_into_final_third, minutes),
      },
      {
        label: "Blocks",
        value: perNinety(ev.blocked_passes, minutes),
      },
    );
  }
  if (stats.headedShots != null) {
    output.push({
      label: "Headed shots",
      value: perNinety(stats.headedShots, minutes),
    });
  }

  const efficiency: StatRow[] = [];
  let defDribblesFaced = 0;
  if (ev) {
    efficiency.push(
      pctRow("Aerial win rate", ev.successful_aerials, ev.total_aerials),
      pctRow("Tackle success", ev.successful_tackles, ev.total_tackles),
      pctRow("Pass accuracy", ev.successful_passes, ev.total_passes),
    );
    defDribblesFaced = ev.total_tackles + ev.challenges_lost;
    if (defDribblesFaced >= 5) {
      efficiency.push(pctRow("Tackles faced won %", ev.successful_tackles, defDribblesFaced));
    }
    if (ev.crosses_attempted >= 10) {
      efficiency.push(pctRow("Cross completion %", ev.crosses_completed, ev.crosses_attempted));
    }
  }
  if (stats.headedShotsOnTargetPct != null) {
    efficiency.push(rateRow("Headed SoT %", stats.headedShotsOnTargetPct));
  }

  const season: StatRow[] = [];
  if (ev) {
    if (defDribblesFaced > 0)
      season.push({ label: "Dribbles faced", value: String(defDribblesFaced) });
    if (ev.poss_in_pen_area > 0)
      season.push({
        label: "Touches in opp. box",
        value: String(ev.poss_in_pen_area),
      });
    if (ev.dispossessions > 0)
      season.push({ label: "Dispossessions", value: String(ev.dispossessions) });
    if (ev.crosses_attempted >= 5)
      season.push({ label: "Crosses", value: String(ev.crosses_attempted) });
  }
  if (stats.penaltiesTaken != null && stats.penaltiesScored != null) {
    season.push({
      label: "Penalties scored",
      value: `${stats.penaltiesScored}/${stats.penaltiesTaken}`,
    });
  }
  if (stats.freeKickGoals != null) {
    season.push({ label: "Free-kick goals", value: String(stats.freeKickGoals) });
  }
  // Defensive context: clean sheets + goals conceded across appearances.
  // Surfaced for defenders since their performance correlates with team-level
  // defensive output. Only show when we have appearance data.
  if (app && app.matches_played > 0) {
    season.push({ label: "Clean sheets", value: String(app.clean_sheets) });
    season.push({ label: "Goals conceded", value: String(app.goals_conceded) });
  }

  const sections: StatSection[] = [
    { title: "Output (per 90)", rows: output },
    { title: "Efficiency", rows: efficiency },
    { title: "Season", rows: season },
  ];
  const discipline = disciplineSection(ev);
  if (discipline) sections.push(discipline);
  return sections;
}

function goalkeeperSections(
  ev: PlayerEventStats | null,
  app: PlayerAppearanceStats | null,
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
    // No percentileKey — "passes" percentile is pass VOLUME, not accuracy.
    pctRow("Distribution accuracy", ev.successful_passes, ev.total_passes),
  ];

  const season: StatRow[] = [
    { label: "Total saves", value: String(ev.saves) },
    { label: "Punches", value: String(ev.punches) },
    { label: "Pickups", value: String(ev.keeper_pickups) },
  ];
  if (app && app.matches_played > 0) {
    season.push(
      { label: "Clean sheets", value: String(app.clean_sheets) },
      { label: "Goals conceded", value: String(app.goals_conceded) },
    );
  }

  return [
    { title: "Output (per 90)", rows: output },
    { title: "Efficiency", rows: efficiency },
    { title: "Season", rows: season },
  ];
}

/* ═══════════════════════════════════════════════════════════
   VALUE BAR — fill represents the absolute % value of a rate row.
   Differs from PercentileBar by having no trailing number (the row
   value text already shows the %) and a uniform team-colour fill.
   ═══════════════════════════════════════════════════════════ */
function ValueBar({ pct, teamColour }: { pct: number; teamColour: string }) {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <div
      className="w-[60px] h-[3px] rounded-full overflow-hidden shrink-0"
      style={{ background: "rgba(var(--fs-ink-rgb),0.06)" }}
    >
      <div
        className="h-full rounded-full"
        style={{
          width: `${v}%`,
          background: teamColour,
          transition: "width 0.4s ease",
        }}
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   CARD CHIPS — small yellow/red rectangles for discipline rows.
   Caps visible chips at 8 with a "+N" overflow indicator so the
   row stays compact for serial-yellows offenders.
   ═══════════════════════════════════════════════════════════ */
function CardChips({ count, kind }: { count: number; kind: "yellow" | "red" }) {
  const colour = kind === "yellow" ? "#eab308" : "#dc2626";
  const visible = Math.min(count, 8);
  const overflow = count - visible;
  return (
    <div className="flex items-center gap-[3px] shrink-0">
      {Array.from({ length: visible }).map((_, i) => (
        <span
          key={i}
          className="block"
          style={{
            width: 5,
            height: 7,
            background: colour,
            borderRadius: 1,
            boxShadow: `0 0 4px ${colour}66`,
          }}
        />
      ))}
      {overflow > 0 && (
        <span className="text-[9px] text-text-primary/40 ml-0.5 tabular-nums">
          +{overflow}
        </span>
      )}
    </div>
  );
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
  else if (value >= 50) barColour = "rgba(var(--fs-ink-rgb),0.55)";
  else barColour = "rgba(194,96,90,0.75)";

  return (
    <div
      className="w-[60px] h-[3px] rounded-full overflow-hidden shrink-0"
      style={{ background: "rgba(var(--fs-ink-rgb),0.06)" }}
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
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */
export function AdvancedStats({
  stats,
  positionCategory,
  eventStats,
  longBalls,
  appearanceStats,
  minutes,
  radarData,
  teamColour,
  competitionLabel = "Premier League 2025/26",
}: AdvancedStatsProps) {
  // Build sections per position
  let sections: StatSection[];
  switch (positionCategory) {
    case "Forward":
      sections = forwardSections(stats, eventStats, minutes);
      break;
    case "Midfielder":
      sections = midfielderSections(stats, eventStats, longBalls, minutes);
      break;
    case "Defender":
      sections = defenderSections(stats, eventStats, appearanceStats, minutes);
      break;
    case "Goalkeeper":
      sections = goalkeeperSections(eventStats, appearanceStats, minutes);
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
      <h2 className="text-text-muted text-[12px] uppercase tracking-widest font-semibold mb-3">
        {sectionTitle}
      </h2>

      <div className="space-y-4">
        {sections.map((section) => {
          // Per-section bar-grammar explainer. Only sections that contain
          // bars get a caption; numeric-only sections (Season, Discipline)
          // stay clean.
          const sectionCaption =
            section.title === "Output (per 90)"
              ? "Bars show percentile rank vs position peers"
              : section.title === "Efficiency"
                ? "Bars show the absolute success rate"
                : null;

          return (
          <div key={section.title}>
            {/* Subtle section subheading */}
            <div className="mb-1.5 px-1 flex items-baseline justify-between gap-3">
              <p className="text-[9px] uppercase tracking-[0.15em] text-text-primary/30 font-semibold">
                {section.title}
              </p>
              {sectionCaption && (
                <p className="text-[9px] text-text-primary/30 normal-case tracking-normal font-normal text-right">
                  {sectionCaption}
                </p>
              )}
            </div>

            <div className="bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] border border-text-primary/[0.06] divide-y divide-text-primary/[0.04]">
              {section.rows.map((r) => {
                const percentile = r.percentileKey
                  ? pctMap[r.percentileKey]
                  : undefined;

                // Visualisation precedence (mutually exclusive):
                //   1. percentile bar — peer-rank context, gets a trailing rank number
                //   2. value bar      — absolute % of a rate
                //   3. card chips     — discipline rows only
                const showPctBar = percentile != null;
                const showValueBar = !showPctBar && r.valuePct != null;
                const showChips =
                  !showPctBar &&
                  !showValueBar &&
                  r.cardKind != null &&
                  r.cardCount != null;

                return (
                  <div
                    key={r.label}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <span className="text-text-secondary text-sm shrink-0">
                      {r.label}
                    </span>

                    <div className="flex items-center gap-3 min-w-0">
                      {/* Fixed-width viz slot — bars & chips share the same
                          horizontal lane so they line up vertically across
                          rows and across sections. Empty when the row has
                          no viz; the value column stays right-anchored. */}
                      <div className="w-[90px] flex items-center gap-2 shrink-0">
                        {showPctBar && (
                          <>
                            <PercentileBar
                              pct={percentile!}
                              teamColour={colour}
                            />
                            <span className="text-[10px] font-mono text-text-primary/35 tabular-nums w-[22px] text-right whitespace-nowrap">
                              {Math.round(percentile!)}
                            </span>
                          </>
                        )}
                        {showValueBar && (
                          <ValueBar pct={r.valuePct!} teamColour={colour} />
                        )}
                        {showChips && (
                          <CardChips
                            count={r.cardCount!}
                            kind={r.cardKind!}
                          />
                        )}
                      </div>
                      <span className="text-sm font-medium tabular-nums text-text-primary min-w-[52px] text-right whitespace-nowrap">
                        {r.value}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          );
        })}
      </div>

      {/* One-line caption — matches the radar chart caption style. Was the
          literal "Premier League 2025/26", which captioned a Real Madrid
          player's numbers with the wrong league. */}
      <p className="text-center text-[10px] font-mono text-text-primary/45 uppercase tracking-widest mt-3">
        {competitionLabel}
      </p>
    </div>
  );
}
