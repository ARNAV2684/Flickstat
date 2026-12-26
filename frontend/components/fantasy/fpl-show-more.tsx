"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/**
 * A list that opens in place, for server-rendered rows.
 *
 * THE ROWS DECIDE WHAT IS HIDDEN, not this component: a row past the preview
 * carries `hidden group-data-[open=true]/more:flex`, and this only flips
 * `data-open` on the wrapper. So the rows stay on the server, and one button
 * can open several lists at once (the Out and In columns of a Wildcard).
 *
 * `display: none` while closed, so the hidden rows are out of the tab order
 * and a screen reader's way too.
 */
export function FplShowMore({
  total,
  children,
}: {
  /** How many the list holds in all, for the button's words. */
  total: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div data-open={open} className="group/more">
      <div id={id}>{children}</div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="mt-2 flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[8px] bg-text-primary/[0.05] text-label-small text-text-primary/80 transition-colors duration-150 ease-out hover:bg-text-primary/[0.1] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none lg:min-h-9"
      >
        {open ? "Show fewer" : `Show all ${total}`}
        <ChevronDown
          aria-hidden="true"
          className={`size-4 transition-transform duration-150 ease-out motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
    </div>
  );
}
