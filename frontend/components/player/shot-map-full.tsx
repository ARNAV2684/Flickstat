import type { Shot } from "@/types/feed";
import type { TeamBadge } from "./match-filter-strip";
import type { ShotMapInitial } from "./use-shot-map-model";
import { ShotMapDesktop } from "./shot-map-desktop";
import { ShotMapMobile } from "./shot-map-mobile";

interface ShotMapProps {
  shots: Shot[];
  playerName: string;
  teamColour: string | null;
  teamName: string | null;
  teams?: TeamBadge[];
  /** No-match-selected subtitle (default EPL). WC passes "World Cup 2026". */
  competitionLabel?: string;
  /** Hide the (H)/(A) venue tag — WC fixtures are neutral single-legs. */
  neutralVenue?: boolean;
  /** Open with these controls set (the viz API's embeds). */
  initial?: ShotMapInitial;
}

/**
 * Shot map — picks the mobile or desktop card.
 *
 * The two are genuinely separate components (design 4a and 3a respectively),
 * sharing their maths via useShotMapModel but none of their markup.
 *
 * The choice is made in CSS rather than by measuring the viewport in JS. This
 * page is statically prerendered and cached (`cacheLife("max")`), so the
 * server has no way to know the device: a JS/matchMedia switch would have to
 * render nothing — or the wrong card — on first paint, then swap after
 * hydration, costing a layout shift on every visit. A CSS breakpoint gets the
 * right card painted in the very first frame.
 */
export function ShotMapFull({
  shots,
  playerName,
  teamColour,
  teamName,
  teams = [],
  competitionLabel = "2025/26 · Premier League",
  neutralVenue = false,
  initial,
}: ShotMapProps) {
  if (shots.length === 0) return null;

  const shared = {
    shots,
    playerName,
    teamColour,
    teamName,
    teams,
    competitionLabel,
    neutralVenue,
    initial,
  };

  return (
    <div>
      <h2 className="text-eyebrow text-text-muted mb-3">
        Shot Map
      </h2>

      <div className="lg:hidden">
        <ShotMapMobile {...shared} />
      </div>

      <div className="hidden lg:block">
        <ShotMapDesktop {...shared} />
      </div>
    </div>
  );
}
