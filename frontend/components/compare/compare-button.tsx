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
 * Disabled when there are < 2 candidates to choose from — early
 * pre-season corner case where we just don't have anyone meaningful
 * to compare against. Uses the bucket label for the disabled-state
 * tooltip / aria so it's clear why.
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

  // Need at least one candidate other than the current player.
  const otherCount = candidates.filter(
    (c) => c.normalized_name.replace(/ /g, "-") !== currentPlayerSlug,
  ).length;
  const disabled = otherCount === 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        aria-label={
          disabled
            ? `No other ${label.toLowerCase()} available to compare`
            : `Compare ${currentPlayerName} with another ${label.toLowerCase().replace(/s$/, "")}`
        }
        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-[var(--radius-card)] border bg-white/[0.02] hover:bg-white/[0.04] disabled:opacity-40 disabled:cursor-not-allowed transition-colors group"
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
