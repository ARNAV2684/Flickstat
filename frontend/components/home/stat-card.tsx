import type {
  PassEvent,
  TouchEvent,
  DefensiveAction,
  GameweekTopShooter,
  GameweekTopCreator,
  GameweekTopDribbler,
  GameweekTopGoalkeeper,
  GameweekTopDefender,
  GameweekLeaderBase,
} from "@/types/player";
import type { Shot } from "@/types/feed";
import Image from "next/image";
import Link from "next/link";

import { ShotMapThumb } from "./viz/shot-map-thumb";
import { PassMapThumb } from "./viz/pass-map-thumb";
import { DribbleMapThumb } from "./viz/dribble-map-thumb";
import { SaveMapThumb } from "./viz/save-map-thumb";
import { DefensiveActionsThumb } from "./viz/defensive-actions-thumb";

/* ══════════════════════════════════════════════════════════════════════
   Variant config — one per gameweek leader card
   ══════════════════════════════════════════════════════════════════════ */
export type StatCardVariant =
  | "golden-boot"
  | "creative-king"
  | "dribble-king"
  | "save-king"
  | "defensive-workhorse";

export const VARIANT_CONFIG: Record<StatCardVariant, { tag: string }> = {
  "golden-boot":         { tag: "Attacking King · This Week" },
  "creative-king":       { tag: "Creative King · This Week" },
  "dribble-king":        { tag: "Dribble King · This Week" },
  "save-king":           { tag: "Save King · This Week" },
  "defensive-workhorse": { tag: "Defensive King · This Week" },
};

/* ══════════════════════════════════════════════════════════════════════
   Per-variant viz payload — parent passes whichever one matches.
   ══════════════════════════════════════════════════════════════════════ */
export interface StatCardVizPayload {
  /** Shot King — pre-filtered shots for this player in the gameweek */
  shots?: Shot[];
  /** Creative King — pre-filtered key passes for this player in the gameweek */
  keyPasses?: PassEvent[];
  /** Dribble King — pre-filtered successful TakeOn events */
  takeOns?: TouchEvent[];
  /** Save King — pre-filtered save events (rendered as a dribble/heat map style for now) */
  saves?: TouchEvent[];
  /** Defensive Workhorse — tackles + interceptions in the gameweek */
  defensiveActions?: DefensiveAction[];
}

/** Union of every leader shape a StatCard can display. */
export type StatCardPlayer =
  | GameweekTopShooter
  | GameweekTopCreator
  | GameweekTopDribbler
  | GameweekTopGoalkeeper
  | GameweekTopDefender;

/* ══════════════════════════════════════════════════════════════════════
   Match-context subtitle — "vs Chelsea · Sat 12 Apr" or "2 matches this week"
   ══════════════════════════════════════════════════════════════════════ */
export function formatMatchContext(p: GameweekLeaderBase): string | null {
  if (p.match_count > 1) return `${p.match_count} matches this week`;
  if (!p.match_home || !p.match_away || !p.match_date) return null;
  const playerTeam = p.team_name ?? "";
  // Figure out whether the player was home or away for "vs X" phrasing.
  // Fall back to the away team if we can't match.
  const opponent = p.match_home === playerTeam ? p.match_away
                  : p.match_away === playerTeam ? p.match_home
                  : p.match_away;
  const venue = p.match_home === playerTeam ? "(H)" : p.match_away === playerTeam ? "(A)" : "";
  const d = new Date(p.match_date + "T00:00:00");
  const days = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const label = `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
  return `vs ${opponent} ${venue} · ${label}`.trim().replace(/\s+/g, " ");
}

/* ══════════════════════════════════════════════════════════════════════
   Stats row under the photo (mono numbers)
   ══════════════════════════════════════════════════════════════════════ */
function StatValue({ value, label }: { value: string | number; label: string }) {
  return (
    // flex-1 + min-w-0: each stat cell takes an equal share of the parent's
    // width, and long labels ("Interceptions") wrap to a second line inside
    // their own cell instead of overflowing the card. Without this, the flex
    // row lets cells grow to their intrinsic width and the tail gets clipped
    // by the card's overflow-hidden on narrow mobile widths.
    <div className="flex-1 min-w-0">
      <p className="font-mono text-[20px] font-black text-text-primary/85 leading-none">{value}</p>
      <p className="font-mono text-[9px] uppercase tracking-[0.8px] text-text-primary/25 mt-1 leading-tight break-words">{label}</p>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   Main component
   ══════════════════════════════════════════════════════════════════════ */
interface StatCardProps {
  variant: StatCardVariant;
  player: StatCardPlayer;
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
  const matchContext = formatMatchContext(player);

  const stats = getStats(variant, player);
  const hero = getHeroViz(variant, colour, viz);

  return (
    <Link href={`/player/${slug}`} className="block">
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative">
        {/* Team colour accent glow */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: `linear-gradient(135deg, ${colour}18 0%, transparent 55%)` }}
        />
        {/* Glass sheen */}
        <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.02] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

        <div className="relative p-4">
          {/* Tag row */}
          <div className="flex items-center gap-2 mb-3">
            {rank && (
              <span className="font-mono text-[10px] font-black text-text-primary/20">#{rank}</span>
            )}
            <span className="font-mono text-[10px] uppercase tracking-[2px] text-text-primary/[0.2]">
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
                <div className="relative w-[48px] h-[48px] shrink-0 rounded-lg overflow-hidden bg-text-primary/[0.03] border border-text-primary/[0.05]">
                  {player.photo_url ? (
                    // unoptimized: serves the Supabase URL directly instead
                    // of proxying through /_next/image. Without this,
                    // html-to-image's capture mangles the optimized URL
                    // and every exported card ends up showing the same
                    // player photo. Photos are already only 48x48 so
                    // optimisation buys us very little here.
                    // crossOrigin: required so html-to-image's canvas
                    // serialization isn't blocked by "tainted canvas"
                    // protection. Without this, exported PNGs randomly
                    // drop player photos on Android devices with stricter
                    // CORS cache behaviour.
                    <Image src={player.photo_url} alt={player.name} fill sizes="48px" className="object-cover" unoptimized crossOrigin="anonymous" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-text-primary/25 text-lg font-bold">
                      {player.name.charAt(0)}
                    </div>
                  )}
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="text-[10px] font-medium text-text-primary/35 tracking-wide truncate">{firstName}</p>
                  <p className="text-[16px] font-black tracking-tight text-text-primary/90 leading-tight truncate">
                    {lastName}
                  </p>
                </div>
              </div>

              {/* Position + team — team is dropped when not linked yet
                  (e.g. a league whose player↔team join is still incomplete)
                  rather than rendering a literal "· null". */}
              <p className="text-[10px] text-text-primary/25 truncate">
                {[position, player.team_name].filter(Boolean).join(" · ")}
              </p>

              {/* Match context — which match the stat came from */}
              {matchContext && (
                <p
                  className="text-[10px] font-medium mb-2 truncate"
                  style={{ color: `${colour}cc` }}
                >
                  {matchContext}
                </p>
              )}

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
                  // unoptimized for the same reason as the photo above —
                  // avoids the html-to-image + /_next/image mis-resolution
                  // that made every exported card show the wrong badge.
                  // crossOrigin matches the photo above — keeps canvas clean
                  // for html-to-image export.
                  <Image src={player.badge_url} alt="" width={14} height={14} className="object-contain opacity-50" unoptimized crossOrigin="anonymous" />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom accent ── the old footer row (FlickStat watermark text +
            legacy ShareButton) was removed here. The card is now wrapped
            by <Shareable> at the call site, which provides a unified
            flickstat.com watermark (export-only, bottom-left) and share
            button (bottom-right). Padding-bottom on the accent keeps the
            card's visual footprint close to what it was before. */}
        <div className="pb-2.5" />
        <div
          className="h-[2px]"
          style={{ background: `linear-gradient(90deg, transparent, ${colour}33, transparent)` }}
        />
      </div>
    </Link>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   Variant → right-column stat trio (gameweek totals, not season)
   ══════════════════════════════════════════════════════════════════════ */
export function getStats(
  variant: StatCardVariant,
  p: StatCardPlayer,
): { value: string | number; label: string }[] {
  switch (variant) {
    case "golden-boot": {
      const s = p as GameweekTopShooter;
      // Goals first — this card ranks by goals (most lethal attacker of
      // the week), with shots as a secondary signal of attacking volume.
      return [
        { value: s.goals, label: "Goals" },
        { value: s.shots, label: "Shots" },
      ];
    }
    case "creative-king": {
      const c = p as GameweekTopCreator;
      return [{ value: c.key_passes, label: "Key Passes" }];
    }
    case "dribble-king": {
      const d = p as GameweekTopDribbler;
      const pct = d.dribbles_success_pct ?? 0;
      return [
        { value: d.dribbles_successful, label: "Successful" },
        { value: d.dribbles_attempted, label: "Attempted" },
        { value: `${Math.round(Number(pct))}%`, label: "Rate" },
      ];
    }
    case "save-king": {
      const g = p as GameweekTopGoalkeeper;
      return [{ value: g.saves, label: "Saves" }];
    }
    case "defensive-workhorse": {
      const w = p as GameweekTopDefender;
      return [
        { value: w.def_actions_total, label: "Actions" },
        { value: w.tackles, label: "Tackles" },
        { value: w.interceptions, label: "Interceptions" },
      ];
    }
  }
}

/* ══════════════════════════════════════════════════════════════════════
   Variant → hero visualization (left column)
   ══════════════════════════════════════════════════════════════════════ */
export function getHeroViz(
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

    case "save-king":
      return <SaveMapThumb saves={viz.saves ?? []} colour={colour} />;

    case "defensive-workhorse":
      return <DefensiveActionsThumb actions={viz.defensiveActions ?? []} colour={colour} />;
  }
}
