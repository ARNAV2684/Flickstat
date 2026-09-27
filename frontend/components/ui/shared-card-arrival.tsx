"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Lands a shared link on the card it was sent for.
 *
 * A link produced by `Shareable` carries `?v=<card id>`. This mounts once per
 * page, finds that card and scrolls to it, then flashes a ring so the person
 * who received the link can see which thing they were being shown.
 *
 *
 * WHY IT WAITS INSTEAD OF SCROLLING ON MOUNT.
 *
 * Cards stream in behind `<Suspense>`, so on a cold load the target usually
 * does not exist yet when this effect first runs. Worse, an element that
 * exists but is still collapsed is a trap: scroll to a zero-height node and it
 * grows underneath the viewport afterwards, leaving the reader below the thing
 * they came for. `replacements-section.tsx` documents the same failure and
 * solves it the same way, by scrolling only once the target has real height.
 *
 * So this polls for the element AND for `offsetHeight`, and gives up after
 * `DEADLINE_MS`. The deadline matters: `?v=` can name a card that does not
 * exist on this page at all (a stale link, a player whose shot map has no
 * data and never renders), and a loop without an end would sit there forever.
 *
 *
 * WHY IT IS CLIENT-ONLY.
 *
 * Reading `?v=` in a server component would make every page carrying it
 * dynamic, dropping the partial prerender and sending each request back to the
 * database. That is the exact load problem the build fixes of 2026-09-24 were
 * about. `player-dossier-panel.tsx` keeps `useSearchParams` out of its subtree
 * for the same reason. Here the hook is isolated in a leaf component that
 * renders nothing, so nothing above it re-renders when the parameter changes.
 */

// TEN SECONDS, NOT THREE. Three was measured against a warm page and failed
// the moment the load was cold: the card had not streamed in yet, the loop
// gave up, and the link silently landed at the top of the page with no hint
// that it was supposed to go anywhere. That is the slow-phone, bad-signal case
// this feature exists for, so the budget has to cover it. Nothing is lost by
// waiting: the loop is cancelled the moment the reader touches the page.
const DEADLINE_MS = 10000;
const POLL_MS = 100;
/** Matches the flash animation in globals.css. */
const FLASH_MS = 1600;
/**
 * How long to keep correcting after the first scroll, and how far the card is
 * allowed to drift before we do.
 *
 * ONE SCROLL IS NOT ENOUGH, which cost a round of testing to learn. Landing on
 * the card is not the end of the story: the cards ABOVE it are still streaming,
 * and every one that resolves pushes this one further down. Measured on a
 * player page, a single correct scroll left the target 1459px below the fold a
 * second later. Checking that the target itself had height (which the first
 * version did) says nothing about what is still growing above it.
 */
const SETTLE_MS = 2500;
const SETTLE_TICK_MS = 300;
const DRIFT_TOLERANCE_PX = 24;

function SharedCardArrivalInner() {
  const searchParams = useSearchParams();
  const cardId = searchParams.get("v");

  useEffect(() => {
    if (!cardId) return;

    let timer: number | undefined;
    let flashTimer: number | undefined;
    let cancelled = false;
    const startedAt = Date.now();

    // IF THE READER STARTS READING, STOP. While we are waiting for the card to
    // arrive they can scroll wherever they like, and yanking the page out from
    // under them a few seconds later is worse than never scrolling at all.
    // Any deliberate input cancels the pending jump.
    function giveWayToReader() {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    }
    const interactions = ["wheel", "touchstart", "keydown"] as const;
    interactions.forEach((name) =>
      window.addEventListener(name, giveWayToReader, { passive: true, once: true }),
    );

    function attempt() {
      if (cancelled) return;

      const target = document.getElementById(cardId!);

      // Present but not yet laid out counts as not ready: scrolling now would
      // put the card above the fold once it fills out.
      if (target && target.offsetHeight > 0) {
        // A long smooth scroll across a tall page is exactly the motion people
        // who ask for less of it are asking about. `replacements-section.tsx`
        // makes the same check; keep them in step.
        const reduced = window.matchMedia?.(
          "(prefers-reduced-motion: reduce)",
        ).matches;

        target.scrollIntoView({
          behavior: reduced ? "auto" : "smooth",
          block: "start",
        });

        // The ring is how the recipient knows WHICH card was meant. Under
        // reduced motion the class is still applied; the animation itself is
        // disabled in CSS so it appears and fades without pulsing.
        target.classList.add("share-arrival-flash");
        flashTimer = window.setTimeout(() => {
          target.classList.remove("share-arrival-flash");
        }, FLASH_MS);

        // Hold the card in place while the rest of the page finishes arriving.
        // `scroll-margin-top` is where `block: "start"` puts it, so that is the
        // position to defend.
        const settleUntil = Date.now() + SETTLE_MS;
        const marginTop =
          parseFloat(window.getComputedStyle(target).scrollMarginTop) || 0;

        function correct() {
          if (cancelled || Date.now() > settleUntil) return;

          const drift = Math.abs(target!.getBoundingClientRect().top - marginTop);
          if (drift > DRIFT_TOLERANCE_PX) {
            target!.scrollIntoView({
              // Corrections are always instant. A second smooth scroll while
              // the first is still easing reads as the page fighting itself.
              behavior: "auto",
              block: "start",
            });
          }
          timer = window.setTimeout(correct, SETTLE_TICK_MS);
        }

        timer = window.setTimeout(correct, SETTLE_TICK_MS);
        return;
      }

      if (Date.now() - startedAt > DEADLINE_MS) return;
      timer = window.setTimeout(attempt, POLL_MS);
    }

    attempt();

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      if (flashTimer) window.clearTimeout(flashTimer);
      interactions.forEach((name) =>
        window.removeEventListener(name, giveWayToReader),
      );
    };
  }, [cardId]);

  return null;
}

/**
 * `useSearchParams` forces a client bailout unless it sits under a Suspense
 * boundary, and every page that mounts this is otherwise prerendered. Wrapping
 * it here means callers can drop `<SharedCardArrival />` anywhere without
 * having to remember that.
 */
export function SharedCardArrival() {
  return (
    <Suspense fallback={null}>
      <SharedCardArrivalInner />
    </Suspense>
  );
}
