import type { PassEvent } from "@/types/player";
import type { TeamBadge } from "./match-filter-strip";
import type { PassMapInitial } from "./use-pass-map-model";
import { PassMapDesktop } from "./pass-map-desktop";
import { PassMapMobile } from "./pass-map-mobile";

interface PassMapFlowProps {
  passes: PassEvent[];
  playerName: string;
  teamColour: string | null;
  teamName: string | null;
  teams?: TeamBadge[];
  /** No-match-selected subtitle (default EPL). */
  competitionLabel?: string;
  /** Hide the (H)/(A) venue tag — neutral single-leg fixtures. */
  neutralVenue?: boolean;
  /** Open with these controls set (the viz API's embeds). */
  initial?: PassMapInitial;
}

/**
 * Pass map — picks the mobile or desktop card.
 *
 * The two are genuinely separate components (design 1c and 1a respectively),
 * sharing their maths via usePassMapModel and pass-map-geometry but none of
 * their markup. They cannot share markup: the pitch is horizontal on desktop
 * and upright on mobile, so even the SVG's viewBox and every coordinate in it
 * differ.
 *
 * The choice is made in CSS rather than by measuring the viewport in JS, for
 * the same reason as the shot map next door: this page is statically
 * prerendered and cached (`cacheLife("max")`), so the server cannot know the
 * device. A matchMedia switch would have to paint nothing — or the wrong card
 * — on first frame and swap after hydration, costing a layout shift on every
 * visit. See the warning at the top of components/ui/use-media-query.ts.
 */
export function PassMapFlow({
  passes,
  playerName,
  teamColour,
  teamName,
  teams = [],
  competitionLabel = "2025/26 · Premier League",
  neutralVenue = false,
  initial,
}: PassMapFlowProps) {
  if (passes.length === 0) return null;

  const shared = {
    passes,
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
      <div className="lg:hidden">
        <PassMapMobile {...shared} />
      </div>

      <div className="hidden lg:block">
        <PassMapDesktop {...shared} />
      </div>
    </div>
  );
}
