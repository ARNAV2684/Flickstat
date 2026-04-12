import type {
  PlayerWithStats,
  PassEvent,
  TouchEvent,
  DefensiveAction,
  RadarData,
  TopDribbler,
  TopDefensiveWorkhorse,
} from "@/types/player";
import type { Shot } from "@/types/feed";
import Link from "next/link";

import { ShareButton } from "@/components/ui/share-button";
import { ShotMapThumb } from "./viz/shot-map-thumb";
import { PassMapThumb } from "./viz/pass-map-thumb";
import { DribbleMapThumb } from "./viz/dribble-map-thumb";
import { RadarChartThumb } from "./viz/radar-chart-thumb";
import { DefensiveActionsThumb } from "./viz/defensive-actions-thumb";

/* ══════════════════════════════════════════════════════════════════════
   Variant config
   ══════════════════════════════════════════════════════════════════════ */
export type StatCardVariant =
  | "golden-boot"
  | "creative-king"
  | "dribble-king"
  | "most-complete"
  | "defensive-workhorse";

const VARIANT_CONFIG: Record<StatCardVariant, { tag: string; title: string }> = {
  "golden-boot":         { tag: "Golden Boot Race",    title: "TOP SCORER" },
  "creative-king":       { tag: "Creative King",       title: "TOP CREATOR" },
  "dribble-king":        { tag: "Dribble King",        title: "TOP DRIBBLER" },
  "most-complete":       { tag: "Most Complete",       title: "COMPLETE PLAYER" },
  "defensive-workhorse": { tag: "Defensive Workhorse", title: "DEFENSIVE KING" },
};

/* ══════════════════════════════════════════════════════════════════════
   Per-variant viz payload — parent passes whichever one matches.
   Keeps the prop surface narrow and fully typed per variant.
   ══════════════════════════════════════════════════════════════════════ */
export interface StatCardVizPayload {
  /** Golden Boot — pre-filtered shots for this player (attacking half) */
  shots?: Shot[];
  /** Creative King — pre-filtered key passes for this player */
  keyPasses?: PassEvent[];
  /** Dribble King — pre-filtered TakeOn events for this player */
  takeOns?: TouchEvent[];
  /** Highest Rated — radar percentile data */
  radarData?: RadarData | null;
  /** Defensive Workhorse — full defensive actions */
  defensiveActions?: DefensiveAction[];
}

/* ══════════════════════════════════════════════════════════════════════
   Stats row under the photo (mono numbers)
   ══════════════════════════════════════════════════════════════════════ */
function StatValue({ value, label }: { value: string | number; label: string }) {
  return (
    <div>
      <p className="font-mono text-[20px] font-black text-white/85 leading-none">{value}</p>
      <p className="font-mono text-[7px] uppercase tracking-[0.8px] text-white/25 mt-1">{label}</p>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   Main component
   ══════════════════════════════════════════════════════════════════════ */
interface StatCardProps {
  variant: StatCardVariant;
  player: PlayerWithStats | TopDribbler | TopDefensiveWorkhorse;
  rank?: number;
  viz: StatCardVizPayload;
}

export function StatCard({ variant, player, rank, viz }: StatCardProps) {
  const config = VARIANT_CONFIG[variant];
  const colour = player.colour_primary ?? "#2e2b2c";
  const slug = player.normalized_name?.replace(/ /g, "-") ?? "";
  const firstName = player.name.split(" ").slice(0, -1).join(" ") || player.name;
  const lastName = player.name.split(" ").slice(-1)[0];
  const position = player.position ?? "Unknown";

  const stats = getStats(variant, player);
  const hero = getHeroViz(variant, colour, viz);

  return (
    <Link href={`/player/${slug}`} className="block">
      <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden relative">
        {/* Team colour accent glow */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: `linear-gradient(135deg, ${colour}18 0%, transparent 55%)` }}
        />
        {/* Glass sheen */}
        <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-white/[0.02] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

        <div className="relative p-4">
          {/* Tag row */}
          <div className="flex items-center gap-2 mb-3">
            {rank && (
              <span className="font-mono text-[10px] font-black text-white/20">#{rank}</span>
            )}
            <span className="font-mono text-[8px] uppercase tracking-[2px] text-white/[0.2]">
              {config.tag}
            </span>
          </div>

          {/* ── 2-column: viz-dominant (55% / 45%) ── */}
          <div className="flex gap-3 items-start">
            {/* Left: Hero viz (wider) */}
            <div className="flex-[1.25] min-w-0" style={{ aspectRatio: "360 / 220" }}>
              {hero}
            </div>

            {/* Right: Player info + stats */}
            <div className="flex-1 min-w-0 flex flex-col">
              {/* Photo + Name */}
              <div className="flex items-start gap-2 mb-2">
                <div className="w-[48px] h-[48px] shrink-0 rounded-lg overflow-hidden bg-white/[0.03] border border-white/[0.05]">
                  {player.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white/25 text-lg font-bold">
                      {player.name.charAt(0)}
                    </div>
                  )}
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="text-[10px] font-medium text-white/35 tracking-wide truncate">{firstName}</p>
                  <p className="text-[16px] font-black tracking-tight text-white/90 leading-tight truncate">
                    {lastName}
                  </p>
                </div>
              </div>

              {/* Position + team */}
              <p className="text-[9px] text-white/25 mb-2 truncate">
                {position} &middot; {player.team_name}
              </p>

              {/* Stats row (stacked on narrow col) */}
              <div className="flex gap-3 mt-auto">
                {stats.map((s, i) => (
                  <StatValue key={i} value={s.value} label={s.label} />
                ))}
              </div>

              {/* Market value + badge */}
              <div className="flex items-center gap-2 mt-2.5">
                {player.market_value_tm && (
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[7.5px] font-bold"
                    style={{ background: `${colour}22`, color: `${colour}ee` }}
                  >
                    {player.market_value_tm}
                  </span>
                )}
                {player.badge_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={player.badge_url} alt="" className="w-3.5 h-3.5 object-contain opacity-50" />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* FlickStat watermark + share button + bottom accent */}
        <div className="flex items-center justify-between px-4 pb-2.5 relative">
          <p className="font-mono text-[6px] text-white/[0.1] tracking-[2px] uppercase">
            FlickStat &middot; EPL 2025/26
          </p>
          <ShareButton
            playerSlug={slug}
            playerName={player.name}
            colour={colour}
            size="sm"
          />
        </div>
        <div
          className="h-[2px]"
          style={{ background: `linear-gradient(90deg, transparent, ${colour}33, transparent)` }}
        />
      </div>
    </Link>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   Variant → right-column stat trio
   ══════════════════════════════════════════════════════════════════════ */
function getStats(
  variant: StatCardVariant,
  p: PlayerWithStats | TopDribbler | TopDefensiveWorkhorse,
): { value: string | number; label: string }[] {
  switch (variant) {
    case "golden-boot":
      return [
        { value: p.goals_us ?? 0, label: "Goals" },
        { value: Number(p.npxg_us ?? 0).toFixed(1), label: "npxG" },
        { value: p.assists_us ?? 0, label: "Assists" },
      ];
    case "creative-king":
      return [
        { value: Number(p.xa_us ?? 0).toFixed(1), label: "xA" },
        { value: p.assists_us ?? 0, label: "Assists" },
        { value: p.key_passes_us ?? 0, label: "Key Passes" },
      ];
    case "dribble-king": {
      const d = p as TopDribbler;
      const pct = d.dribbles_success_pct ?? 0;
      return [
        { value: d.dribbles_successful ?? 0, label: "Successful" },
        { value: d.dribbles_attempted ?? 0, label: "Attempted" },
        { value: `${Math.round(Number(pct))}%`, label: "Success Rate" },
      ];
    }
    case "most-complete":
      return [
        { value: p.goals_us ?? 0, label: "Goals" },
        { value: p.assists_us ?? 0, label: "Assists" },
        { value: p.key_passes_us ?? 0, label: "Key Passes" },
      ];
    case "defensive-workhorse": {
      const w = p as TopDefensiveWorkhorse;
      return [
        { value: w.def_actions_total ?? 0, label: "Actions" },
        { value: w.tackles ?? 0, label: "Tackles" },
        { value: w.interceptions ?? 0, label: "Interceptions" },
      ];
    }
  }
}

/* ══════════════════════════════════════════════════════════════════════
   Variant → hero visualization (left column)
   ══════════════════════════════════════════════════════════════════════ */
function getHeroViz(
  variant: StatCardVariant,
  colour: string,
  viz: StatCardVizPayload,
): React.ReactElement {
  switch (variant) {
    case "golden-boot":
      return <ShotMapThumb shots={viz.shots ?? []} colour={colour} />;

    case "creative-king":
      return <PassMapThumb passes={viz.keyPasses ?? []} colour={colour} />;

    case "dribble-king":
      return <DribbleMapThumb takeOns={viz.takeOns ?? []} colour={colour} />;

    case "most-complete":
      return viz.radarData ? (
        <RadarChartThumb radarData={viz.radarData} colour={colour} profile="full" />
      ) : (
        <div
          className="w-full h-full rounded-lg flex items-center justify-center"
          style={{
            background: "rgba(255,255,255,0.018)",
            border: "1px solid rgba(255,255,255,0.045)",
          }}
        >
          <p className="font-mono text-[8px] text-white/20">no radar data</p>
        </div>
      );

    case "defensive-workhorse":
      return <DefensiveActionsThumb actions={viz.defensiveActions ?? []} colour={colour} />;
  }
}
