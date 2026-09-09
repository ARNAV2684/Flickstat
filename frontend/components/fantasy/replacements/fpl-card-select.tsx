"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { fplSelectHref, type FplTeamParams } from "@/lib/utils/fpl-replacements";

/**
 * Makes one server-rendered player card selectable.
 *
 * WHY THIS IS A CLIENT COMPONENT, WHEN NOTHING ELSE ON THE PITCH IS.
 *
 * Two requirements collide, and this is the only thing that satisfies both:
 *
 *   1. The pitch must show WHICH player is selected — a ring on him, the other
 *      fourteen dimmed. That has to be legible from the table several hundred
 *      pixels below, so it is not optional decoration.
 *   2. Selecting a player must NOT make the pitch flicker. The squad sits
 *      inside a `<Suspense>` boundary; if any server component above it read
 *      `?sel=` from `searchParams`, every click would re-run that component,
 *      re-suspend the boundary, and drop the page to its skeleton before
 *      repainting an identical pitch.
 *
 * Reading the param on the SERVER satisfies (1) and breaks (2). Reading it
 * here satisfies both: the server tree never depends on `sel`, so it never
 * re-renders when `sel` changes, and the highlight is applied in the browser
 * from a hook that re-runs on navigation for free.
 *
 * THE CARD ITSELF STAYS ON THE SERVER. It arrives as `children` — already
 * rendered, photos, fixture pills, club wash and all — and this component only
 * wraps it in a link and two classes. A client component may render
 * server-rendered children passed as props; that is the whole reason this
 * costs a few hundred bytes rather than moving the squad to the client.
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
  const searchParams = useSearchParams();

  const raw = searchParams.get("sel");
  const parsed = raw === null ? Number.NaN : Number.parseInt(raw, 10);
  const selectedId = Number.isFinite(parsed) ? parsed : null;

  const isSelected = selectedId === elementId;
  // Nothing recedes until something is chosen. Dimming fourteen cards on first
  // load, before the reader has done anything, reads as a rendering fault.
  const isDimmed = selectedId !== null && !isSelected;

  // Everything currently in the URL, so the built href keeps the gameweek and
  // the reach step. Read from the live params rather than threaded down: this
  // component already has them, and a prop would be a second source of truth.
  const current: FplTeamParams = {
    gw: numberParam(searchParams.get("gw")),
    sel: selectedId,
    st: numberParam(searchParams.get("st")),
  };

  const label = isSelected
    ? `${playerName} — selected. Choose again to clear.`
    : `Find replacements for ${playerName}`;

  return (
    <Link
      href={fplSelectHref(current, elementId)}
      // The table is below the fold on most screens and has its own anchor;
      // jumping to the top of the page on every selection would lose the pitch.
      scroll={false}
      title={label}
      aria-label={label}
      // `aria-current`, not `aria-pressed`: this is a link, and aria-pressed is
      // defined for buttons. "The current item in a set" is what it means here.
      aria-current={isSelected ? "true" : undefined}
      className={`group block w-full cursor-pointer rounded-[0.55em] transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none ${
        isSelected ? "ring-2 ring-accent" : ""
      } ${isDimmed ? "opacity-55 hover:opacity-100" : ""}`}
    >
      {children}
    </Link>
  );
}

function numberParam(raw: string | null): number | null {
  if (raw === null) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}
