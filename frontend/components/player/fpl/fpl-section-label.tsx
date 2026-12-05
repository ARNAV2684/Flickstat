import type { ReactNode } from "react";

/**
 * The dotted underline that says "this label explains itself". Lives here, not in
 * the client `fpl-stat-tip.tsx`, because a string exported from a
 * "use client" file reaches a server component as a client reference, not
 * a string. A tile's own label can wear it — the tile, not the label, is the trigger.
 * It disappears from the share image: `Shareable` marks its export clone with
 * `data-shareable-capture`, and an underline in a posted image is a promise
 * nobody can tap.
 */
export const TIP_CUE =
  "underline decoration-dotted decoration-text-primary/35 underline-offset-[3px] [[data-shareable-capture]_&]:no-underline";

/**
 * The one heading style inside the FPL card: a mono micro-label on the left,
 * an optional quiet aside (a legend, a window, an average) on the right.
 *
 * One component so the card has exactly one heading voice. The old panel had
 * three, at 10px, 11px and 11px-at-a-different-opacity, and no reader could
 * tell which headings outranked which.
 */
export function SectionLabel({
  children,
  aside,
}: {
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h4 className="m-0 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
        {children}
      </h4>
      {aside && (
        <span className="font-mono text-[11px] tabular-nums text-text-primary/50">
          {aside}
        </span>
      )}
    </div>
  );
}
