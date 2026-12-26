"use client";

import type { ReactNode } from "react";
import { FplPreviewCard } from "./fpl-preview-card";
import { useFplSelection } from "./selection-context";

/**
 * Makes one server-rendered player card selectable.
 *
 * WHY THIS IS A CLIENT COMPONENT, WHEN NOTHING ELSE ON THE PITCH IS.
 *
 * Two requirements collide, and this is the only thing that satisfies both:
 *
 *   1. The pitch must show WHICH player is selected — a ring on his plate, the
 *      other fourteen dimmed. That has to be legible from the table several hundred
 *      pixels below, so it is not optional decoration.
 *   2. Selecting a player must NOT make the pitch flicker. The squad sits
 *      inside a `<Suspense>` boundary; if any server component above it read
 *      the selection from `searchParams`, every click would re-run that
 *      component, re-suspend the boundary, and drop the page to its skeleton
 *      before repainting an identical pitch.
 *
 * Reading the selection on the SERVER satisfies (1) and breaks (2). Reading it
 * here satisfies both: the server tree never depends on the selection, so it
 * never re-renders when the selection changes.
 *
 * A BUTTON, NOT A LINK, AND NOT A URL. This used to navigate to `?sel=<id>`.
 * That made the selection part of any shared link — see the note on
 * `FplSelectionProvider` — so it is now a plain toggle against React state.
 * Nothing navigates, which also means nothing to suppress: the `scroll={false}`
 * that used to stop each click jumping to the top of the page is gone with the
 * navigation that caused it.
 *
 * THE CARD ITSELF STAYS ON THE SERVER. It arrives as `children` — already
 * rendered, photo, crest, plate and all — and this component only wraps it in a
 * button and a class. The ring is the card's own: its plate draws one when the
 * `group` around it is `aria-pressed`, because a ring on this button would
 * frame the empty grass beside his head too. A client component may render
 * server-rendered children passed as props; that is the whole reason this
 * costs a few hundred bytes rather than moving the squad to the client.
 *
 *
 * IT NO LONGER PROMISES A REPLACEMENT TABLE, AND THAT IS A CORRECTION.
 *
 * A click used to load the table below; it now opens the dossier panel beside
 * the pitch, and the table waits behind that panel's own button. So the label
 * says what the click does — shows his stats — and the `aria-controls` that
 * pointed at `#replacements` has MOVED to the button that actually opens it.
 * Leaving it here would tell a screen-reader user that this card controls a
 * region it does not, which is worse than having no relationship declared.
 */
export function FplCardSelect({
  elementId,
  playerName,
  children,
}: {
  elementId: number;
  /** For the accessible label — "Salah" beats "this player". */
  playerName: string;
  children: ReactNode;
}) {
  const { selectedElementId, toggle, compare, hover } = useFplSelection();

  const isSelected = selectedElementId === elementId;
  // Nothing recedes until something is chosen. Dimming fourteen cards on first
  // load, before the reader has done anything, reads as a rendering fault.
  //
  // DARKENED AND DRAINED, NOT MADE TRANSPARENT. There is no box behind a player,
  // so at 55% opacity the pitch markings ran across his face.
  const isDimmed = selectedElementId !== null && !isSelected;
  // A hovered suggestion wins over the pinned comparison, so moving along the
  // rail's avatars previews each one, and leaving them falls back to it.
  const preview = isSelected ? (hover ?? compare) : null;

  const label = preview
    ? `${playerName} — selected. Previewing ${preview.web_name} in his slot. Choose again to clear.`
    : isSelected
      ? `${playerName} — selected. Choose again to clear.`
      : `Show ${playerName}'s stats`;

  return (
    <button
      type="button"
      onClick={() => toggle(elementId)}
      title={label}
      aria-label={label}
      // `aria-pressed`, not `aria-current`: this is a toggle button now rather
      // than a link, and "the current item in a set" no longer describes it —
      // there is no set of pages to be current within.
      aria-pressed={isSelected}
      className={`group relative block w-full cursor-pointer rounded-[8px] text-left transition-[filter] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none ${
        isDimmed
          ? "brightness-[0.82] saturate-[0.4] hover:brightness-100 hover:saturate-100 dark:brightness-[0.62] dark:hover:brightness-100"
          : ""
      }`}
    >
      {/* The real card stays in the flow while a preview sits over it, so the
          slot keeps its exact size. `invisible`, not removed: removing it
          would let the preview decide the height. */}
      <span className={`block ${preview ? "invisible" : ""}`}>{children}</span>
      {preview && <FplPreviewCard key={preview.fpl_element_id} candidate={preview} />}
    </button>
  );
}
