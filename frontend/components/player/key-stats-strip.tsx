import type { PlayerProfile, PlayerEventStats, PositionCategory, RadarData } from "@/types/player";
import type { TeamBadge } from "@/lib/utils/team-badge";
import { formatStat } from "@/lib/utils/stats";
import {
  buildPlayerMatchSeries,
  lastFive,
  type MatchEventSources,
} from "@/lib/utils/player-match-series";
import { KeyStatsTiles, type KeyStatTile } from "./key-stats-tiles";

interface KeyStat {
  label: string;
  value: string;
  /**
   * Key into the derived per-match series (see player-match-series.ts).
   * Only event-derived metrics have one — season aggregates like xA and
   * xG Chain have no per-match breakdown available on the client.
   */
  seriesKey?: string;
  /**
   * Key into the radar percentile maps. Omitted for rate stats — our
   * percentiles are per-90 volume, so ranking a success rate against them
   * would be misleading (same rule advanced-stats.tsx follows).
   */
  pctKey?: string;
  /**
   * Raw count behind `value`, used for the per-90 line. For "x/y" stats this
   * is the attempted total, matching the basis the percentile is built on.
   */
  raw?: number | null;
  /** Qualifier folded into the per-90 line, e.g. "7.22 attempted per 90". */
  rawQualifier?: string;
}

interface KeyStatsStripProps {
  /** Clubs with badges + provider aliases, for the Last-5 opponent badges. */
  teams?: TeamBadge[];
  player: PlayerProfile;
  positionCategory: PositionCategory;
  eventStats: PlayerEventStats | null;
  teamColour?: string | null;
  /**
   * Percentile source for the tile underlines + reveal drawer. Optional —
   * without it the strip renders as plain tiles (no hairline, no rank), which
   * is what players below the season's minutes floor and the compare page
   * get.
   */
  radarData?: RadarData | null;
  /**
   * Minutes bar in force for the displayed competition-season, used only to
   * explain an absent percentile. It moves with the season (migration 0115),
   * so it is passed in rather than imported as a constant. Null when unknown
   * — the copy then avoids naming a figure rather than inventing one.
   */
  minutesFloor?: number | null;
  /**
   * Event arrays the page already fetched, used to derive the per-match
   * "Last 5" sparkline in the reveal drawer. Optional — omit it (as the
   * compare page does) and no sparkline is rendered anywhere.
   */
  matchEvents?: MatchEventSources;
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
    { label: "Goals", value: String(player.goals_us ?? "—"), pctKey: "goals", seriesKey: "goals", raw: player.goals_us },
    { label: "Assists", value: String(player.assists_us ?? "—"), pctKey: "assists", raw: player.assists_us },
    { label: "npxG", value: formatStat(player.npxg_us != null ? Number(player.npxg_us) : null), pctKey: "npxg", seriesKey: "npxg", raw: player.npxg_us != null ? Number(player.npxg_us) : null },
    { label: "xA", value: formatStat(player.xa_us != null ? Number(player.xa_us) : null), pctKey: "xa", raw: player.xa_us != null ? Number(player.xa_us) : null },
    { label: "Key Passes", value: String(player.key_passes_us ?? "—"), pctKey: "key_passes", seriesKey: "key_passes", raw: player.key_passes_us },
  ];
  if (ev) {
    stats.push(
      { label: "Prog. Passes", value: String(ev.progressive_passes), pctKey: "prog_passes", seriesKey: "prog_passes", raw: ev.progressive_passes },
      { label: "Take-ons", value: `${ev.successful_take_ons}/${ev.total_take_ons}`, pctKey: "take_ons", seriesKey: "take_ons", raw: ev.total_take_ons, rawQualifier: "attempted" },
    );
  }
  stats.push(
    { label: "xG Chain", value: formatStat(player.xg_chain_us != null ? Number(player.xg_chain_us) : null), pctKey: "xg_chain", raw: player.xg_chain_us != null ? Number(player.xg_chain_us) : null },
  );
  return stats;
}

function midfielderStats(player: PlayerProfile, ev: PlayerEventStats | null): KeyStat[] {
  // Attacking
  const stats: KeyStat[] = [
    { label: "Goals", value: String(player.goals_us ?? "—"), pctKey: "goals", seriesKey: "goals", raw: player.goals_us },
    { label: "Assists", value: String(player.assists_us ?? "—"), pctKey: "assists", raw: player.assists_us },
    { label: "xA", value: formatStat(player.xa_us != null ? Number(player.xa_us) : null), pctKey: "xa", raw: player.xa_us != null ? Number(player.xa_us) : null },
  ];
  // Creation
  if (ev) {
    stats.push(
      { label: "Key Passes", value: String(ev.key_passes_event), pctKey: "key_passes", seriesKey: "key_passes", raw: ev.key_passes_event },
      { label: "Prog. Passes", value: String(ev.progressive_passes), pctKey: "prog_passes", seriesKey: "prog_passes", raw: ev.progressive_passes },
      { label: "Pass Acc.", value: pct(ev.successful_passes, ev.total_passes), seriesKey: "pass_acc" },
      // Defensive
      { label: "Tackles", value: `${ev.successful_tackles}/${ev.total_tackles}`, pctKey: "tackles", seriesKey: "tackles", raw: ev.total_tackles, rawQualifier: "attempted" },
      { label: "Interceptions", value: String(ev.interceptions), pctKey: "interceptions", seriesKey: "interceptions", raw: ev.interceptions },
      { label: "Take-ons", value: `${ev.successful_take_ons}/${ev.total_take_ons}`, pctKey: "take_ons", seriesKey: "take_ons", raw: ev.total_take_ons, rawQualifier: "attempted" },
      { label: "Recoveries", value: String(ev.ball_recoveries), pctKey: "recoveries", seriesKey: "recoveries", raw: ev.ball_recoveries },
    );
  } else {
    stats.push(
      { label: "Key Passes", value: String(player.key_passes_us ?? "—"), pctKey: "key_passes", seriesKey: "key_passes", raw: player.key_passes_us },
      { label: "xG Chain", value: formatStat(player.xg_chain_us != null ? Number(player.xg_chain_us) : null), pctKey: "xg_chain", raw: player.xg_chain_us != null ? Number(player.xg_chain_us) : null },
      { label: "xG Buildup", value: formatStat(player.xg_buildup_us != null ? Number(player.xg_buildup_us) : null), pctKey: "xg_buildup", raw: player.xg_buildup_us != null ? Number(player.xg_buildup_us) : null },
    );
  }
  return stats;
}

function defenderStats(player: PlayerProfile, ev: PlayerEventStats | null): KeyStat[] {
  // Defensive
  const stats: KeyStat[] = [];
  if (ev) {
    stats.push(
      { label: "Tackles", value: `${ev.successful_tackles}/${ev.total_tackles}`, pctKey: "tackles", seriesKey: "tackles", raw: ev.total_tackles, rawQualifier: "attempted" },
      { label: "Aerials", value: `${ev.successful_aerials}/${ev.total_aerials}`, pctKey: "aerials", seriesKey: "aerials", raw: ev.total_aerials, rawQualifier: "contested" },
      { label: "Clearances", value: String(ev.clearances), pctKey: "clearances", seriesKey: "clearances", raw: ev.clearances },
      { label: "Interceptions", value: String(ev.interceptions), pctKey: "interceptions", seriesKey: "interceptions", raw: ev.interceptions },
      { label: "Recoveries", value: String(ev.ball_recoveries), pctKey: "recoveries", seriesKey: "recoveries", raw: ev.ball_recoveries },
      // Creative / progressive
      { label: "Prog. Passes", value: String(ev.progressive_passes), pctKey: "prog_passes", seriesKey: "prog_passes", raw: ev.progressive_passes },
      { label: "Pass Acc.", value: pct(ev.successful_passes, ev.total_passes), seriesKey: "pass_acc" },
      { label: "Key Passes", value: String(ev.key_passes_event), pctKey: "key_passes", seriesKey: "key_passes", raw: ev.key_passes_event },
    );
  } else {
    stats.push(
      { label: "Goals", value: String(player.goals_us ?? "—"), pctKey: "goals", seriesKey: "goals", raw: player.goals_us },
      { label: "Assists", value: String(player.assists_us ?? "—"), pctKey: "assists", raw: player.assists_us },
    );
  }
  return stats;
}

function goalkeeperStats(_player: PlayerProfile, ev: PlayerEventStats | null): KeyStat[] {
  if (!ev) return [];
  return [
    { label: "Saves", value: String(ev.saves), pctKey: "saves", seriesKey: "saves", raw: ev.saves },
    { label: "Claims", value: String(ev.claims), pctKey: "claims", seriesKey: "claims", raw: ev.claims },
    { label: "Sweeper", value: String(ev.keeper_sweeper), pctKey: "sweeper", seriesKey: "sweeper", raw: ev.keeper_sweeper },
    { label: "Punches", value: String(ev.punches), seriesKey: "punches", raw: ev.punches },
    { label: "Smothers", value: String(ev.smothers), seriesKey: "smothers", raw: ev.smothers },
    { label: "Pickups", value: String(ev.keeper_pickups), seriesKey: "pickups", raw: ev.keeper_pickups },
    { label: "Pass Acc.", value: pct(ev.successful_passes, ev.total_passes), seriesKey: "pass_acc" },
  ];
}

/* ═══════════════════════════════════════════════════════════
   PERCENTILE RESOLUTION
   ═══════════════════════════════════════════════════════════ */

const PEER_NOUN: Record<PositionCategory, string> = {
  Forward: "forwards",
  Midfielder: "midfielders",
  Defender: "defenders",
  Goalkeeper: "goalkeepers",
};

interface Ranked {
  pct: number;
  peerLabel: string;
}

/**
 * Position peers first (the more meaningful baseline), all-outfield as the
 * fallback — mirroring how advanced-stats.tsx merges the two maps. The peer
 * label travels with the number so the drawer always names the right cohort
 * instead of assuming one.
 */
function resolvePercentile(radar: RadarData | null | undefined, key: string | undefined): Ranked | null {
  if (!radar || !key) return null;

  const peer = radar.percentiles?.[key];
  if (peer != null) {
    return {
      pct: peer,
      peerLabel: `${radar.peer_count} ${PEER_NOUN[radar.position_category] ?? "peers"}`,
    };
  }

  const outfield = radar.full?.[key];
  if (outfield != null) {
    return { pct: outfield, peerLabel: `${radar.outfield_count} outfield players` };
  }

  return null;
}

/** Per-90 line. Volume only — rate stats carry no `raw`. */
function per90Line(raw: number | null | undefined, minutes: number | null, qualifier?: string): string | null {
  if (raw == null || minutes == null || minutes < 1) return null;
  const value = ((raw / minutes) * 90).toFixed(2);
  return qualifier ? `${value} ${qualifier} per 90` : `${value} per 90`;
}

/**
 * The drawer's read of the number. Every branch restates the percentile in
 * plain words — no claim beyond what the percentile itself establishes.
 */
function readFor(
  ranked: Ranked | null,
  hasRadar: boolean,
  isRate: boolean,
  minutesFloor?: number | null,
): string {
  if (!ranked) {
    if (isRate) {
      return "Success rates aren't ranked here — the percentiles on this strip measure per-90 volume, so a rate would be scored against the wrong baseline.";
    }
    if (!hasRadar) {
      return minutesFloor != null
        ? `No percentile yet — peer ranks need at least ${minutesFloor} minutes this season so small samples can't land in inflated percentiles. That bar rises as the season is played.`
        : "No percentile yet — peer ranks need more minutes this season so small samples can't land in inflated percentiles.";
    }
    return "No peer baseline for this metric in the current position radar.";
  }

  const { pct: p, peerLabel } = ranked;
  const top = Math.max(1, Math.round(100 - p));

  if (p >= 90) return `Top ${top}% of ${peerLabel} — elite for the role.`;
  if (p >= 80) return `Top ${top}% of ${peerLabel} — comfortably clear of the positional median.`;
  if (p >= 60) return `Top ${top}% of ${peerLabel} — above the positional median.`;
  if (p >= 40) return `Around the positional median for ${peerLabel}.`;
  return `Below the positional median — ${Math.round(p)}% of ${peerLabel} rank lower.`;
}

export function KeyStatsStrip({ player, positionCategory, eventStats, teamColour, radarData, minutesFloor, matchEvents, title, teams = [] }: KeyStatsStripProps) {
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
  const hasRadar = !!radarData && !!(radarData.full || radarData.percentiles);

  // Per-match series for the Last-5 sparkline. `lastFive` returns null until
  // the player has actually played LAST_N matches, so early in a season (or
  // for a fringe player) the sparkline column simply doesn't render — a
  // two-match "trend" is noise, not form.
  const built = matchEvents ? buildPlayerMatchSeries(matchEvents, player.team_name, teams) : null;

  const tiles: KeyStatTile[] = stats.map((s) => {
    const ranked = resolvePercentile(radarData, s.pctKey);
    return {
      label: s.label,
      value: s.value,
      pct: ranked?.pct ?? null,
      peerLabel: ranked?.peerLabel ?? null,
      per90: per90Line(s.raw, player.minutes_us, s.rawQualifier),
      note: readFor(ranked, hasRadar, s.pctKey == null && s.raw == null, minutesFloor),
      last5: lastFive(built, s.seriesKey),
    };
  });

  return (
    <div>
      <div className="flex items-baseline gap-2.5 mb-3 flex-wrap">
        <h2 className="text-text-muted text-[12px] uppercase tracking-widest font-semibold">
          {title ?? "Key Numbers"}
        </h2>
        {hasRadar && (
          <p className="text-[11px] text-text-primary/25">
            Click a stat for its percentile
          </p>
        )}
      </div>

      {/* Tiles + always-open reveal drawer. The client scroller inside breaks
          out of the page's px-4 gutter on mobile and hides the right fade
          once the row is scrolled to the end. */}
      <KeyStatsTiles stats={tiles} teamColour={colour} />
    </div>
  );
}
