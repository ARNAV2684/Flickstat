"use client";

import { useState } from "react";
import { PlayerSearchModal } from "./player-search-modal";
import type { PooledCompareCandidate, PositionCategory } from "@/types/player";

/**
 * "Compare Player" entry point — sits below the player header on
 * /player/[slug]. Tapping it opens the search modal over every league
 * we hold data for, led by the current player's own.
 *
 * Neither position nor league narrows the pool: the compare route has
 * no guard on either, so filtering here would hide pairings the app
 * is happy to render. Where a cross-league pairing genuinely changes
 * how a chart should be read, the compare page says so — see the
 * percentile-baseline caption on /compare/[slugA]/[slugB].
 *
 * Candidates are pre-fetched server-side and passed in as a prop so
 * the modal feels instant when opened. A few hundred rows of slug +
 * display chrome per league.
 *
 * No disabled state — even if `candidates` is empty (e.g. cache
 * miss or a transient RPC failure), the modal can render its own
 * "No <bucket> match" empty state without us blocking the button
 * up front. Defensive guards on the entry point cause confusing
 * UX (cross-cursor with no explanation) more often than they
 * prevent meaningful problems.
 */

interface Props {
  currentPlayerSlug: string;
  currentPlayerName: string;
  positionCategory: PositionCategory;
  candidates: PooledCompareCandidate[];
  /** Player's own competition — the modal leads with it. */
  ownCompetitionCode: string;
  /** Player's team primary colour for accent on the button. */
  teamColour: string | null;
}

const POSITION_LABEL: Record<PositionCategory, string> = {
  Forward: "Forwards",
  Midfielder: "Midfielders",
  Defender: "Defenders",
  Goalkeeper: "Goalkeepers",
};

export function CompareButton({
  currentPlayerSlug,
  currentPlayerName,
  positionCategory,
  candidates,
  ownCompetitionCode,
  teamColour,
}: Props) {
  const [open, setOpen] = useState(false);
  const colour = teamColour ?? "#ffffff";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Compare ${currentPlayerName} with another player`}
        data-cursor="wrap"
        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-[var(--radius-card)] border bg-text-primary/[0.02] hover:bg-text-primary/[0.04] transition-colors group"
        style={{ borderColor: `${colour}28` }}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-text-primary/55 group-hover:text-text-primary/80 transition-colors"
        >
          {/* Two opposing arrows — "compare" glyph */}
          <path d="M8 3L4 7l4 4" />
          <path d="M4 7h16" />
          <path d="M16 21l4-4-4-4" />
          <path d="M20 17H4" />
        </svg>
        <span className="text-[16px] font-semibold text-text-primary/75 group-hover:text-text-primary/95 transition-colors">
          Compare Player
        </span>
      </button>

      {open && (
        <PlayerSearchModal
          onClose={() => setOpen(false)}
          currentPlayerSlug={currentPlayerSlug}
          currentPlayerName={currentPlayerName}
          candidates={candidates}
          ownCompetitionCode={ownCompetitionCode}
        />
      )}
    </>
  );
}
