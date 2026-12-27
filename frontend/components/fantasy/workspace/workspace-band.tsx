"use client";

import { useState, type ReactNode } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { FPL_PAINT, FPL_TURF } from "../fpl-pitch";
import { FplPreviewCard } from "../replacements/fpl-preview-card";
import { useFplSelection } from "../replacements/selection-context";

/**
 * One line of your squad on grass, with the candidate standing in your
 * player's place.
 *
 * ONE LINE, NOT ELEVEN DOTS. A small whole pitch had room for a coloured dot
 * and half a name; a single line has room for the same cards the team page
 * draws, so the preview looks like the real thing.
 *
 * THE CARDS ARE SERVER-RENDERED and handed in as nodes, the same pattern as
 * `FplCardSelect`: the squad never crosses into the bundle. What is decided
 * here is only which line to show and who is standing in for whom.
 *
 * IT OPENS ON YOUR PLAYER'S LINE. The tabs look at another one without
 * changing whose replacements are listed; choosing a teammate does change it,
 * and the band goes back to following the selection.
 */

export interface SquadLinePlayer {
  elementId: number;
  /** The short name on the card. */
  name: string;
  /** "Florian Wirtz", for the page's heading. */
  fullName: string;
  /** "GKP", "DEF"... The bench line mixes them. */
  position: string;
  card: ReactNode;
}

export interface SquadLine {
  key: string;
  label: string;
  players: SquadLinePlayer[];
}

export function FplWorkspaceBand({
  lines,
  candidate,
}: {
  lines: SquadLine[];
  /** Drawn in the selected player's place, dashed and labelled. */
  candidate: FplCandidate | null;
}) {
  const { selectedElementId, toggle } = useFplSelection();
  // Null = follow the selection. A tab press belongs to the player it was
  // pressed for, so it is dropped when another one is chosen.
  const [browsing, setBrowsing] = useState<{
    key: string;
    forElement: number | null;
  } | null>(null);

  const own = lines.find((l) =>
    l.players.some((p) => p.elementId === selectedElementId),
  );
  const line =
    (browsing?.forElement === selectedElementId
      ? lines.find((l) => l.key === browsing.key)
      : undefined) ??
    own ??
    lines[0];
  if (!line) return null;

  return (
    <div
      className={`@container relative flex min-h-[13rem] flex-col gap-4 overflow-hidden rounded-t-[14px] px-3.5 pb-3.5 pt-3 ${FPL_TURF} ${FPL_PAINT}`}
    >
      {/* The halfway line and the lower half of the centre circle, over four
          mown stripes. The same chalk as the pitch. */}
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full"
        fill="none"
      >
        <rect width="25%" height="100%" fill="var(--fpl-mow)" />
        <rect x="50%" width="25%" height="100%" fill="var(--fpl-mow)" />
        <path d="M0 .5h4000" stroke="var(--fpl-line)" />
        <circle cx="50%" cy="0" r="120" stroke="var(--fpl-line)" />
      </svg>

      <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div
          role="group"
          aria-label="Show another line of your team"
          className="flex gap-0.5 rounded-[9px] bg-[color-mix(in_oklab,var(--fpl-turf),var(--color-greys-950)_62%)] p-[3px] dark:bg-[color-mix(in_oklab,var(--fpl-turf),var(--color-greys-950)_45%)]"
        >
          {lines.map((l) => {
            const on = l.key === line.key;
            return (
              <button
                key={l.key}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setBrowsing({ key: l.key, forElement: selectedElementId })
                }
                className={`min-h-9 cursor-pointer rounded-[7px] px-2 text-label-small transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-greys-50 @min-[540px]:px-2.5 lg:min-h-6 motion-reduce:transition-none ${
                  on
                    ? "bg-greys-50 text-greys-950"
                    : "text-greys-50/90 hover:bg-greys-50/15 hover:text-greys-50"
                }`}
              >
                {l.label}
              </button>
            );
          })}
        </div>
        <p className="text-body-small text-greys-950/85 dark:text-greys-50/85 @max-[679px]:hidden">
          Click a teammate to replace him instead
        </p>
      </div>

      <div className="relative mt-auto flex justify-evenly">
        {line.players.map((p) => (
          <TeammateCard
            key={p.elementId}
            player={p}
            selected={p.elementId === selectedElementId}
            candidate={p.elementId === selectedElementId ? candidate : null}
            onSelect={toggle}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * SELECTS, NEVER DESELECTS. On the team view a second click on the same player
 * clears him; here that would leave the page listing replacements for nobody.
 */
function TeammateCard({
  player,
  selected,
  candidate,
  onSelect,
}: {
  player: SquadLinePlayer;
  selected: boolean;
  candidate: FplCandidate | null;
  onSelect: (elementId: number) => void;
}) {
  const label = !selected
    ? `List replacements for ${player.name}`
    : candidate
      ? `${player.name}, selected. Previewing ${candidate.web_name} in his place.`
      : `${player.name}, selected`;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      title={label}
      onClick={() => {
        if (!selected) onSelect(player.elementId);
      }}
      className={`group relative block w-[min(17.5%,122px)] rounded-[8px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
        selected ? "cursor-default" : "cursor-pointer"
      }`}
    >
      {/* Hidden, not removed, so the slot keeps its size under the preview. */}
      <span className={`block ${candidate ? "invisible" : ""}`}>
        {player.card}
      </span>
      {candidate && (
        <FplPreviewCard
          key={candidate.fpl_element_id}
          candidate={candidate}
        />
      )}
    </button>
  );
}
