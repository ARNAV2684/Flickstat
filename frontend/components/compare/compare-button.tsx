"use client";

import { useState } from "react";
import { PlayerSearchModal } from "./player-search-modal";
import type { CompareCandidate, PositionCategory } from "@/types/player";

/**
 * "Compare Player" entry point — sits below the player header on
 * /player/[slug]. Tapping it opens the search modal scoped to the
 * same position bucket as the current player.
 *
 * Candidates are pre-fetched server-side and passed in as a prop so
 * the modal feels instant when opened. Filtered to ~150 players
 * per bucket (excluding the current player), payload is small.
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
  candidates: CompareCandidate[];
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
  teamColour,
}: Props) {
  const [open, setOpen] = useState(false);
  const colour = teamColour ?? "#ffffff";
  const label = POSITION_LABEL[positionCategory];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Compare ${currentPlayerName} with another ${label.toLowerCase().replace(/s$/, "")}`}
        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-[var(--radius-card)] border bg-white/[0.02] hover:bg-white/[0.04] transition-colors group"
        style={{ borderColor: `${colour}28` }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-white/55 group-hover:text-white/80 transition-colors"
        >
          {/* Two opposing arrows — "compare" glyph */}
          <path d="M8 3L4 7l4 4" />
          <path d="M4 7h16" />
          <path d="M16 21l4-4-4-4" />
          <path d="M20 17H4" />
        </svg>
        <span className="text-[13px] font-semibold text-white/75 group-hover:text-white/95 transition-colors">
          Compare Player
        </span>
      </button>

      {open && (
        <PlayerSearchModal
          onClose={() => setOpen(false)}
          currentPlayerSlug={currentPlayerSlug}
          currentPlayerName={currentPlayerName}
          positionLabel={label}
          candidates={candidates}
        />
      )}
    </>
  );
}
