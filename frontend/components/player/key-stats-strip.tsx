import type { PlayerProfile, PlayerEventStats, PositionCategory } from "@/types/player";
import { formatStat } from "@/lib/utils/stats";

interface KeyStat {
  label: string;
  value: string;
  accent?: boolean;
}

interface KeyStatsStripProps {
  player: PlayerProfile;
  positionCategory: PositionCategory;
  eventStats: PlayerEventStats | null;
  teamColour?: string | null;
  /**
   * Override the section heading. Defaults to "Key Numbers" (the
   * profile-page label). The compare flow passes the player's name so
   * a stacked pair is clearly labelled per side.
   */
  title?: string;
}

function pct(num: number, den: number): string {
  if (den === 0) return "—";
  return `${((num / den) * 100).toFixed(1)}%`;
}

function forwardStats(player: PlayerProfile, ev: PlayerEventStats | null): KeyStat[] {
  const stats: KeyStat[] = [
    { label: "Goals", value: String(player.goals_us ?? "—"), accent: true },
    { label: "Assists", value: String(player.assists_us ?? "—") },
    { label: "npxG", value: formatStat(player.npxg_us != null ? Number(player.npxg_us) : null) },
    { label: "xA", value: formatStat(player.xa_us != null ? Number(player.xa_us) : null) },
    { label: "Key Passes", value: String(player.key_passes_us ?? "—") },
  ];
  if (ev) {
    stats.push(
      { label: "Prog. Passes", value: String(ev.progressive_passes) },
      { label: "Take-ons", value: `${ev.successful_take_ons}/${ev.total_take_ons}` },
    );
  }
  stats.push(
    { label: "xG Chain", value: formatStat(player.xg_chain_us != null ? Number(player.xg_chain_us) : null) },
  );
  return stats;
}

function midfielderStats(player: PlayerProfile, ev: PlayerEventStats | null): KeyStat[] {
  // Attacking
  const stats: KeyStat[] = [
    { label: "Goals", value: String(player.goals_us ?? "—"), accent: true },
    { label: "Assists", value: String(player.assists_us ?? "—") },
    { label: "xA", value: formatStat(player.xa_us != null ? Number(player.xa_us) : null) },
  ];
  // Creation
  if (ev) {
    stats.push(
      { label: "Key Passes", value: String(ev.key_passes_event) },
      { label: "Prog. Passes", value: String(ev.progressive_passes) },
      { label: "Pass Acc.", value: pct(ev.successful_passes, ev.total_passes) },
      // Defensive
      { label: "Tackles", value: `${ev.successful_tackles}/${ev.total_tackles}` },
      { label: "Interceptions", value: String(ev.interceptions) },
      { label: "Take-ons", value: `${ev.successful_take_ons}/${ev.total_take_ons}` },
      { label: "Recoveries", value: String(ev.ball_recoveries) },
    );
  } else {
    stats.push(
      { label: "Key Passes", value: String(player.key_passes_us ?? "—") },
      { label: "xG Chain", value: formatStat(player.xg_chain_us != null ? Number(player.xg_chain_us) : null) },
      { label: "xG Buildup", value: formatStat(player.xg_buildup_us != null ? Number(player.xg_buildup_us) : null) },
    );
  }
  return stats;
}

function defenderStats(player: PlayerProfile, ev: PlayerEventStats | null): KeyStat[] {
  // Defensive
  const stats: KeyStat[] = [];
  if (ev) {
    stats.push(
      { label: "Tackles", value: `${ev.successful_tackles}/${ev.total_tackles}`, accent: true },
      { label: "Aerials", value: `${ev.successful_aerials}/${ev.total_aerials}` },
      { label: "Clearances", value: String(ev.clearances) },
      { label: "Interceptions", value: String(ev.interceptions) },
      { label: "Recoveries", value: String(ev.ball_recoveries) },
      // Creative / progressive
      { label: "Prog. Passes", value: String(ev.progressive_passes) },
      { label: "Pass Acc.", value: pct(ev.successful_passes, ev.total_passes) },
      { label: "Key Passes", value: String(ev.key_passes_event) },
    );
  } else {
    stats.push(
      { label: "Goals", value: String(player.goals_us ?? "—") },
      { label: "Assists", value: String(player.assists_us ?? "—") },
    );
  }
  return stats;
}

function goalkeeperStats(_player: PlayerProfile, ev: PlayerEventStats | null): KeyStat[] {
  if (!ev) return [];
  return [
    { label: "Saves", value: String(ev.saves), accent: true },
    { label: "Claims", value: String(ev.claims) },
    { label: "Sweeper", value: String(ev.keeper_sweeper) },
    { label: "Punches", value: String(ev.punches) },
    { label: "Smothers", value: String(ev.smothers) },
    { label: "Pickups", value: String(ev.keeper_pickups) },
    { label: "Pass Acc.", value: pct(ev.successful_passes, ev.total_passes) },
  ];
}

export function KeyStatsStrip({ player, positionCategory, eventStats, teamColour, title }: KeyStatsStripProps) {
  let stats: KeyStat[];

  switch (positionCategory) {
    case "Forward":
      stats = forwardStats(player, eventStats);
      break;
    case "Midfielder":
      stats = midfielderStats(player, eventStats);
      break;
    case "Defender":
      stats = defenderStats(player, eventStats);
      break;
    case "Goalkeeper":
      stats = goalkeeperStats(player, eventStats);
      break;
  }

  stats = stats.filter((s) => s.value !== "—");

  if (stats.length === 0) return null;

  const colour = teamColour || "#ffffff";

  return (
    <div>
      <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
        {title ?? "Key Numbers"}
      </h2>

      {/* Scroll container with fade edges */}
      <div className="relative">
        {/* Right fade hint for scroll — mobile only */}
        <div
          className="absolute right-0 top-0 bottom-0 w-8 z-10 pointer-events-none md:hidden"
          style={{
            background: "linear-gradient(to right, transparent, rgba(10,10,15,0.95))",
          }}
        />

        <div className="flex gap-2.5 overflow-x-auto hide-scrollbar pb-1 pr-8 md:pr-0 md:flex-wrap md:overflow-x-visible">
          {stats.map((s, i) => (
            <div
              key={s.label}
              className="shrink-0 relative overflow-hidden rounded-2xl px-4 py-3.5 text-center min-w-[80px]"
              style={{
                background: s.accent
                  ? `linear-gradient(135deg, ${colour}12 0%, ${colour}06 100%)`
                  : "rgba(255,255,255,0.018)",
                border: s.accent
                  ? `1px solid ${colour}25`
                  : "1px solid rgba(255,255,255,0.04)",
                boxShadow: s.accent
                  ? `0 0 20px ${colour}08, inset 0 1px 0 rgba(255,255,255,0.04)`
                  : "inset 0 1px 0 rgba(255,255,255,0.03)",
              }}
            >
              {/* Glass sheen on accent cards */}
              {s.accent && (
                <div
                  className="absolute top-0 left-0 w-full h-1/2 pointer-events-none"
                  style={{
                    background: "linear-gradient(180deg, rgba(255,255,255,0.04) 0%, transparent 100%)",
                    borderRadius: "16px 16px 0 0",
                  }}
                />
              )}

              {/* Number */}
              <p
                className="text-xl font-bold tabular-nums relative z-[1]"
                style={{
                  color: s.accent ? colour : "rgba(255,255,255,0.88)",
                  textShadow: s.accent ? `0 0 12px ${colour}40` : "none",
                }}
              >
                {s.value}
              </p>

              {/* Label */}
              <p
                className="text-[10px] uppercase tracking-wider mt-1 relative z-[1]"
                style={{
                  color: s.accent ? `${colour}90` : "rgba(255,255,255,0.25)",
                }}
              >
                {s.label}
              </p>

              {/* Rank badge for first stat */}
              {i === 0 && s.accent && (
                <div
                  className="absolute -top-px -right-px px-1.5 py-0.5 rounded-bl-lg rounded-tr-2xl text-[8px] font-semibold uppercase tracking-wider"
                  style={{
                    background: `${colour}18`,
                    color: `${colour}cc`,
                    borderBottom: `1px solid ${colour}15`,
                    borderLeft: `1px solid ${colour}15`,
                  }}
                >
                  ★
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
