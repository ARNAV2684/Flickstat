import type { ShotFaced } from "@/types/player";
import type { SaveMapInitial } from "./use-save-map-model";
import type { TeamBadge } from "./match-filter-strip";
import { SaveMapDesktop } from "./save-map-desktop";
import { SaveMapMobile } from "./save-map-mobile";

interface SaveMapProps {
  shotsFaced: ShotFaced[];
  playerName: string;
  teamColour: string | null;
  teamName: string | null;
  teams?: TeamBadge[];
  /** No-match-selected subtitle (default EPL). WC passes "World Cup 2026". */
  competitionLabel?: string;
  /** Hide the home/away icon — WC fixtures are neutral single-legs. */
  neutralVenue?: boolean;
  /** Open with these controls set (the viz API's embeds). */
  initial?: SaveMapInitial;
}

/**
 * Goalkeeper save map — every on-target shot the keeper faced, saved or
 * conceded, plotted where it was taken from, with the shooter in the reader.
 * The goalkeeper counterpart of ShotMapFull, and built the same way: separate
 * mobile and desktop cards sharing their maths through useSaveMapModel, picked
 * by a CSS breakpoint so the cached, prerendered page paints the right card in
 * the first frame (see the note in shot-map-full.tsx).
 */
export function SaveMapFull({
  shotsFaced,
  playerName,
  teamColour,
  teamName,
  teams = [],
  competitionLabel = "2025/26 · Premier League",
  neutralVenue = false,
  initial,
}: SaveMapProps) {
  if (shotsFaced.length === 0) return null;

  const shared = { shotsFaced, playerName, teamColour, teamName, teams, competitionLabel, neutralVenue, initial };

  return (
    <div>
      <h2 className="text-eyebrow text-text-muted mb-3">
        Save Map
      </h2>

      <div className="lg:hidden">
        <SaveMapMobile {...shared} />
      </div>

      <div className="hidden lg:block">
        <SaveMapDesktop {...shared} />
      </div>
    </div>
  );
}
