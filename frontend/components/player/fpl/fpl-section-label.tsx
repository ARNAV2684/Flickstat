import type { ReactNode } from "react";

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
