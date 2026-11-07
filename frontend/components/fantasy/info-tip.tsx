"use client";

import { Popover, Tooltip } from "radix-ui";
import { useId, useRef, useState, type ReactElement, type ReactNode } from "react";

/**
 * The fantasy area's explanation for a term — what `title=` used to do, done
 * so that keyboard and touch can reach it too.
 *
 * WHY NOT `title`. Every abbreviation in this area — "xGC / 90", "BPS", "Def.
 * con" — used to carry its meaning in a native tooltip, and a native tooltip
 * is mouse-only: it never appears on focus, never on a tap, and a screen
 * reader may or may not announce it depending on the pairing. The meaning was
 * there and two of the three ways people reach this page could not get at it.
 *
 * TWO EXPORTS, BECAUSE THERE ARE TWO KINDS OF TRIGGER.
 *
 *   · `InfoTip` — the term IS the trigger. It renders its own button around
 *     the label (dotted underline, the long-standing "this has a definition"
 *     convention), opens on hover, on keyboard focus and on a tap, and closes
 *     on leave, blur, Escape or a tap anywhere else.
 *   · `HoverHint` — the trigger is already a control with its own job (a sort
 *     header). A tap on it must do THAT job, so this opens on hover and
 *     keyboard focus only, and touch readers get the meaning another way —
 *     the replacement table's column key, for instance.
 *
 * THE DESCRIPTION IS ALWAYS IN THE DOM. Both wire the trigger's
 * `aria-describedby` to a node that exists whether or not the bubble is open,
 * so a screen reader hears "Saves / 90, button, saves per full match…" on
 * focus without the visual bubble having to be the thing that is read. The
 * bubble itself is `aria-hidden` for the same reason: announcing it as well
 * would say every definition twice.
 *
 * A PORTAL, NOT A POSITIONED SPAN. Every place these live is inside something
 * that clips — the dossier is `overflow-hidden`, the table scrolls sideways,
 * and a horizontal scroller clips vertically too — so a bubble drawn inside
 * its trigger's box would be cut off on exactly the rows that need it.
 *
 * NO ENTRY MOTION. The shared tone for this area keeps animation for player
 * selection and live points; a definition simply appears.
 */

const BUBBLE =
  "z-50 max-w-[260px] rounded-[8px] border border-text-primary/10 bg-bg-elevated px-2.5 py-1.5 text-left font-sans text-[12px] font-normal normal-case leading-snug tracking-normal text-text-primary shadow-lg shadow-greys-950/30";

export function InfoTip({
  tip,
  children,
  className = "",
}: {
  /** The definition. A sentence that says what it MEANS. */
  tip: string;
  /** The visible term. */
  children: ReactNode;
  /** Typography for the term, so it can sit inside any label style. */
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  // What started the click that is about to land: "mouse" has already opened
  // the bubble on hover, so its click must keep it open rather than toggle it
  // shut under the pointer. Touch and keyboard toggle.
  const pointerType = useRef<string>("");

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-describedby={id}
          onPointerDown={(e) => {
            pointerType.current = e.pointerType;
          }}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setOpen(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setOpen(false);
          }}
          // Keyboard focus only. A tap also focuses the button, and opening on
          // that focus would have the click straight after it toggle it closed.
          onFocus={(e) => {
            if (e.currentTarget.matches(":focus-visible")) setOpen(true);
          }}
          onBlur={() => setOpen(false)}
          onClick={() => {
            const via = pointerType.current;
            pointerType.current = "";
            setOpen((current) => (via === "mouse" ? true : !current));
          }}
          className={`cursor-help rounded-[3px] text-left underline decoration-text-primary/40 decoration-dotted underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${className}`}
        >
          {children}
        </button>
      </Popover.Anchor>
      <span id={id} hidden>
        {tip}
      </span>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-hidden="true"
          // Focus stays on the term. The bubble holds nothing to interact
          // with, and moving focus into it would make Tab skip the next label.
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          // The trigger is an Anchor, not a Trigger, so Radix counts a tap on
          // it as "outside" — which would close the bubble a moment before the
          // click reopens it. The click handler owns taps on the term.
          onPointerDownOutside={(e) => {
            if (triggerRef.current?.contains(e.target as Node)) e.preventDefault();
          }}
          className={BUBBLE}
        >
          {tip}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * Hover and keyboard-focus hint for a control that already does something.
 *
 * Wraps exactly one element, which must accept a ref and forward props (a
 * plain `<button>` does). That element keeps its own `aria-describedby` — pass
 * one pointing at an always-present description; Radix's own only exists
 * while the bubble is open.
 */
export function HoverHint({
  tip,
  children,
}: {
  tip: string;
  children: ReactElement;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="top"
          sideOffset={6}
          collisionPadding={12}
          aria-hidden="true"
          className={BUBBLE}
        >
          {tip}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** One per table, so the hints share a delay instead of each starting cold. */
export function HintProvider({ children }: { children: ReactNode }) {
  return (
    <Tooltip.Provider delayDuration={250} skipDelayDuration={150}>
      {children}
    </Tooltip.Provider>
  );
}
