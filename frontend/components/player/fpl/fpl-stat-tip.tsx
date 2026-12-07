"use client";

import { Popover } from "radix-ui";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { Tip } from "./fpl-insights";
import { TIP_CUE } from "./fpl-section-label";

/**
 * The FPL card's "what does this mean" bubble — on hover with a mouse, on a
 * tap on a phone, on focus from a keyboard.
 *
 * WHY NOT `title`. The card used to explain itself in native tooltips, which
 * only a mouse can reach: no phone ever showed one, and a phone is where the
 * card is read and shared. And WHY NOT `InfoTip` (components/fantasy): that one
 * makes the WORD the trigger, a one-line definition in a 260px bubble. Here the
 * trigger is the whole tile — a thumb-sized target with nothing to aim at —
 * and the bubble says two things: what the stat is, and what it says about
 * this player.
 *
 * TWO SHAPES:
 *
 *   · `StatTip` — the whole tile is the trigger. A transparent button is laid
 *     over the tile's own content, so the tile keeps its markup (a `dt`/`dd`
 *     pair inside a `dl`, an `li` in a list) and is still one big target.
 *   · `TermTip` — a word in a sentence is the trigger, with the dotted
 *     underline that has meant "this has a definition" for twenty years.
 *
 * HOW IT OPENS, by what the reader is holding:
 *
 *   mouse     hover, after a short delay so sweeping the pointer across the
 *             card does not strobe bubbles; moving straight to the next tile
 *             skips the delay. A click keeps it open rather than toggling it
 *             shut under the pointer.
 *   touch     a tap toggles. A tap anywhere else, or on another tile, closes it.
 *   keyboard  focus opens, blur and Escape close.
 *
 * THE DESCRIPTION IS ALWAYS IN THE DOM. The trigger's `aria-describedby`
 * points at a hidden node that exists whether or not the bubble is open, so a
 * screen reader hears the definition on focus. The bubble itself is
 * `aria-hidden` — announcing it as well would say everything twice.
 *
 * A PORTAL, AND THAT IS WHAT KEEPS IT OUT OF THE SHARE IMAGE. The card is
 * `overflow-hidden` and wrapped in `Shareable`, which exports its subtree. A
 * bubble drawn inside the card would be clipped at the edges and could be
 * photographed; portalled to the body it is neither. The trigger is
 * transparent, so the export cannot see it either.
 */

/** Mouse hover only. Long enough that crossing the card is not a strobe. */
const OPEN_DELAY = 220;
/** Hand-over window: leave one tile and enter the next within it, no delay. */
const WARM_FOR = 400;

// Module-level on purpose: the warm window is shared by every tip on the
// card, so reading along a row of tiles does not wait at each one.
let lastHoverCloseAt = 0;

function useTip() {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  // What started the click about to land. "mouse" has already opened the
  // bubble on hover, so its click keeps it open; touch and keyboard toggle.
  const pointer = useRef("");
  const triggerRef = useRef<HTMLButtonElement>(null);

  const clear = () => {
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    timer.current = undefined;
  };
  useEffect(() => clear, []);

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      pointer.current = e.pointerType;
    },
    onPointerEnter(e: PointerEvent<HTMLButtonElement>) {
      if (e.pointerType !== "mouse") return;
      clear();
      const warm = Date.now() - lastHoverCloseAt < WARM_FOR;
      timer.current = window.setTimeout(() => setOpen(true), warm ? 0 : OPEN_DELAY);
    },
    onPointerLeave(e: PointerEvent<HTMLButtonElement>) {
      if (e.pointerType !== "mouse") return;
      clear();
      if (open) lastHoverCloseAt = Date.now();
      setOpen(false);
    },
    // Keyboard focus only. A tap focuses the button too, and opening on that
    // focus would have the click straight after it toggle the bubble shut.
    onFocus(e: FocusEvent<HTMLButtonElement>) {
      if (e.currentTarget.matches(":focus-visible")) setOpen(true);
    },
    onBlur() {
      clear();
      setOpen(false);
    },
    onClick() {
      const via = pointer.current;
      pointer.current = "";
      clear();
      setOpen((was) => (via === "mouse" ? true : !was));
    },
  };

  return { open, setOpen, handlers, triggerRef };
}

function Bubble({
  tip,
  onOutside,
}: {
  tip: Tip;
  onOutside: (target: EventTarget | null) => boolean;
}) {
  return (
    <Popover.Portal>
      <Popover.Content
        side="top"
        align="center"
        sideOffset={8}
        collisionPadding={12}
        aria-hidden="true"
        // Focus stays on the tile. The bubble holds nothing to interact with,
        // and moving focus into it would make Tab skip the next stat.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        // The trigger is an Anchor, not a Popover.Trigger, so Radix counts a
        // tap on it as "outside" — which would close the bubble a moment
        // before the click reopens it. The click handler owns taps on it.
        onPointerDownOutside={(e) => {
          if (onOutside(e.target)) e.preventDefault();
        }}
        // The portal leaves the panel's `.league-premier-league` scope, so the
        // bubble re-enters it to keep the panel's hairline and gradient.
        className="league-premier-league z-50 w-[min(18rem,calc(100vw-24px))] select-none animate-in fade-in-0 zoom-in-95 duration-150 motion-reduce:animate-none"
      >
        <div className="overflow-hidden rounded-[10px] border border-(--league-hairline) bg-greys-900 shadow-xl shadow-greys-950/60">
          <div className="h-0.5 w-full" style={{ background: "var(--league-gradient)" }} />
          <div className="px-3 pb-3 pt-2.5">
            <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/60">
              {tip.term}
            </p>
            <p className="m-0 mt-1 text-[13px] leading-snug text-text-primary/90">
              {tip.body}
            </p>
            {tip.note && (
              <p className="m-0 mt-2 border-t border-text-primary/10 pt-2 text-[12px] leading-snug text-text-primary/65">
                {tip.note}
              </p>
            )}
          </div>
        </div>
        <Popover.Arrow width={12} height={6} className="fill-greys-900" />
      </Popover.Content>
    </Popover.Portal>
  );
}

function describedBy(tip: Tip) {
  return tip.note ? `${tip.body} ${tip.note}` : tip.body;
}

/**
 * A whole tile as the trigger. `as` keeps the tile's own element — a `div`
 * inside a `dl`, an `li` inside a list — so the markup around it is unchanged.
 * `className` styles the tile, and must give it its radius: the overlay
 * inherits it, so the hover wash and the focus ring follow the tile's corners.
 *
 * NO TIP, NO TRIGGER. A label that explains itself (Price, Goals, Clean
 * sheets) passes no `tip` and renders as the bare tile: no button, no hover
 * wash, no bubble. A bubble that repeats the label teaches the reader that
 * the others are not worth opening either.
 */
export function StatTip({
  tip,
  as: Tag = "div",
  className = "",
  slop = false,
  label,
  children,
}: {
  tip?: Tip;
  as?: "div" | "li" | "section";
  className?: string;
  /** Grow the target 8px up and down without moving anything — for chips. */
  slop?: boolean;
  /** The tile's own accessible name, for a `section`. */
  label?: string;
  children: ReactNode;
}) {
  const { open, setOpen, handlers, triggerRef } = useTip();
  const id = useId();

  if (!tip) {
    return (
      <Tag aria-label={label} className={`relative ${className}`}>
        {children}
      </Tag>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <Tag aria-label={label} className={`relative ${className}`}>
          {children}
          <button
            ref={triggerRef}
            type="button"
            aria-label={`About ${tip.term}`}
            aria-describedby={id}
            data-open={open ? "" : undefined}
            {...handlers}
            className={`absolute inset-0 cursor-help rounded-[inherit] transition-colors duration-150 hover:bg-text-primary/[0.05] data-open:bg-text-primary/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-league-secondary motion-reduce:transition-none ${
              slop ? "after:absolute after:inset-x-0 after:-inset-y-2" : ""
            }`}
          />
          <span id={id} hidden>
            {describedBy(tip)}
          </span>
        </Tag>
      </Popover.Anchor>
      <Bubble tip={tip} onOutside={(t) => !!triggerRef.current?.contains(t as Node)} />
    </Popover.Root>
  );
}

/** A word or phrase inside running text as the trigger. */
export function TermTip({
  tip,
  className = "",
  children,
}: {
  tip: Tip;
  className?: string;
  children: ReactNode;
}) {
  const { open, setOpen, handlers, triggerRef } = useTip();
  const id = useId();

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-describedby={id}
          {...handlers}
          className={`cursor-help rounded-[3px] text-left ${TIP_CUE} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-league-secondary ${className}`}
        >
          {children}
        </button>
      </Popover.Anchor>
      <span id={id} hidden>
        {describedBy(tip)}
      </span>
      <Bubble tip={tip} onOutside={(t) => !!triggerRef.current?.contains(t as Node)} />
    </Popover.Root>
  );
}
