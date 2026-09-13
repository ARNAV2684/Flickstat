"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  loadFplReplacements,
  type FplReplacementsResult,
} from "@/lib/actions/fpl-replacements";
import { parseStretchStep } from "@/lib/utils/fpl-replacements";
import { FplReplacementPanel } from "./replacement-panel";
import { useFplSelection } from "./selection-context";

/**
 * Everything below the chip rail, driven by a selection that lives in state.
 *
 * WHAT THIS REPLACED, AND WHY. This was a server component — `Replacements` in
 * app/fantasy/team/page.tsx — awaiting the page's `searchParams` promise inside
 * its own `<Suspense>` boundary, reading `?sel=` and rendering the panel on the
 * server. That worked, and it put the selection in the URL, which is the thing
 * we no longer want: a link copied out of one manager's address bar opened on
 * another manager's team with a player already chosen. See
 * `FplSelectionProvider` for the full argument.
 *
 * So the selection is state, and the server is reached through an action. The
 * separation the old Suspense boundary bought is preserved by construction:
 * nothing on the server depends on the selection any more, so the pitch above
 * cannot re-suspend when it changes. It could not even if it wanted to.
 *
 * `gw` AND `st` ARE STILL READ FROM THE URL, and still belong there — both
 * describe the view rather than the viewer, so both should survive a share and
 * a refresh. They are inputs to the fetch here, which is why a reach-step click
 * refetches without the selection going anywhere.
 *
 * THE PREVIOUS TABLE STAYS ON SCREEN WHILE THE NEXT ONE LOADS. That is what
 * the old boundary did — no `key` on the selection, so React kept the rendered
 * output until the replacement was ready — and it reads as the table updating
 * rather than as the page reloading. Only the first load of a session gets the
 * skeleton. `aria-busy` says so for anyone who cannot see the difference.
 *
 * THIS SECTION MOUNTS OUTSIDE THE SQUAD'S SUSPENSE BOUNDARY, alongside the
 * provider. Inside it, a `gw` or `st` navigation would re-suspend, unmount this
 * component and throw away both the selection and the fetched table.
 *
 *
 * IT IS NOW GATED ON `replacementsRequested`, NOT ON THE SELECTION ALONE.
 *
 * Selecting a card opens the dossier panel beside the pitch and nothing else.
 * This section — and the three reads behind it — waits for that panel's "See
 * transfer replacements" button. The flag resets on every new selection, so
 * the table can never outlive the player it describes. See
 * `FplSelectionProvider`.
 *
 *
 * AND IT SCROLLS ITSELF INTO VIEW, WHICH THE BUTTON CANNOT DO.
 *
 * The obvious implementation is `scrollIntoView` in the button's click
 * handler, and it cannot work: this section is not mounted when the button is
 * pressed — that is the entire point of the gate — so there is nothing to
 * scroll to yet. The sequence has to be
 *
 *   1. press  →  `requestReplacements()` bumps the request id
 *   2. this component re-renders, is no longer gated, and paints its SKELETON
 *      synchronously (it is stale-on-first-render by construction)
 *   3. an effect here, watching that id, scrolls to the wrapper
 *
 * STEP 2 IS WHAT MAKES STEP 3 LAND IN THE RIGHT PLACE. The skeleton reserves
 * roughly the height of the real table, so the scroll target is already its
 * final size. Scrolling to a zero-height element and then growing it under the
 * viewport is the failure mode this ordering avoids.
 *
 * IT WATCHES THE REQUEST ID, NOT THE BOOLEAN, so a second press scrolls again
 * — by then the table is open and somewhere above the fold, and "take me back
 * to it" is the only thing that press can usefully mean.
 */
export function FplReplacementsSection() {
  const { selectedElementId, replacementsRequested, replacementsRequestId } =
    useFplSelection();
  const searchParams = useSearchParams();

  // The RAW params, not the clamped ones. `gw` is passed on exactly as the URL
  // states it, so `?gw=99` resolves the same way here as it does for the pitch
  // — junk is "no preference", which is how `?gw=banana` renders the current
  // gameweek rather than erroring.
  const rawGameweek = searchParams.get("gw");
  const rawStretch = searchParams.get("st") ?? undefined;
  const step = parseStretchStep(rawStretch);

  // WHAT THE STORED RESULT IS *FOR*, so "are we waiting?" can be answered while
  // rendering rather than after.
  //
  // A SEPARATE `isLoading` FLAG SET INSIDE THE EFFECT CANNOT ANSWER IT IN TIME,
  // and that was a real bug rather than a tidiness point. Effects run after
  // paint, so the first click rendered once with no result and the flag still
  // false — which is the "render nothing" branch — and only painted the
  // skeleton on the following pass. The click visibly did nothing for a frame.
  // Comparing the key during render has no such gap: the moment the selection
  // changes, the stored result no longer matches it and the section is already
  // in its loading state on the very first render.
  const requestKey = `${selectedElementId}|${rawGameweek ?? ""}|${rawStretch ?? ""}`;

  const [loaded, setLoaded] = useState<{
    key: string;
    result: FplReplacementsResult;
  } | null>(null);

  useEffect(() => {
    // THE GUARD THAT ACTUALLY SAVES THE REQUESTS. The one in the render below
    // only stops the skeleton appearing; without this one the fetch still
    // fires on every selection and the gate is decoration.
    if (selectedElementId === null || !replacementsRequested) return;

    // A Server Action cannot be aborted, so staleness is handled on arrival
    // instead: a fast second click must not be overwritten by the slow first
    // response. The cleanup runs before the next effect, so at most one
    // in-flight call can still write.
    let cancelled = false;

    loadFplReplacements({
      elementId: selectedElementId,
      gameweek: rawGameweek === null ? null : Number.parseInt(rawGameweek, 10),
      stretchStep: rawStretch,
    })
      .then((result) => {
        if (!cancelled) setLoaded({ key: requestKey, result });
      })
      .catch(() => {
        // The action already turns a failed FPL read into `unavailable`; this
        // catches the network under it — an action call that never landed.
        if (!cancelled) setLoaded({ key: requestKey, result: { state: "unavailable" } });
      });

    return () => {
      cancelled = true;
    };
  }, [
    selectedElementId,
    replacementsRequested,
    rawGameweek,
    rawStretch,
    requestKey,
  ]);

  // ── The scroll ──
  const scrollTargetRef = useRef<HTMLDivElement>(null);
  // Which request we have already scrolled for. Guards against a re-run that
  // did not come from a press — React's development double-invoke, or a
  // dependency changing for an unrelated reason.
  const scrolledFor = useRef(0);

  useEffect(() => {
    if (replacementsRequestId === 0) return;
    if (scrolledFor.current === replacementsRequestId) return;

    const target = scrollTargetRef.current;
    if (!target) return;
    scrolledFor.current = replacementsRequestId;

    // A smooth scroll IS motion, and a long one across a tall page is exactly
    // the kind that causes trouble for people who have asked for less of it.
    // `match-list.tsx` does the same scroll without this check; do not copy
    // that one wholesale.
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")
      .matches;

    target.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    });
  }, [replacementsRequestId]);

  // Nothing below the chip rail until it has been asked for. The render guard
  // is what stops a skeleton flashing for a selection that never requested a
  // table; the effect guard above is what stops the fetch.
  if (selectedElementId === null || !replacementsRequested) return null;

  // Deselecting does NOT clear `loaded`, which is why re-opening the same
  // player is instant: the key still matches, so his table is on screen for the
  // first render while the refetch confirms it behind him.
  const isStale = loaded === null || loaded.key !== requestKey;
  const result = loaded?.result ?? null;

  // ONE WRAPPER AROUND ALL FOUR OUTCOMES, so the scroll has a single target
  // whichever one is showing. Four `scrollIntoView` targets would be four
  // chances for one of them to be missing a scroll margin.
  let body: ReactNode = null;

  // Nothing to keep on screen yet, so this is the first load of the session.
  if (result === null || result.state === "none") {
    body = isStale ? <ReplacementsSkeleton /> : null;
  } else if (result.state === "unknown_player") {
    body = (
      <section
        className="mt-8 border-t border-text-primary/[0.08] pt-6"
        aria-busy={isStale}
      >
        <p className="text-[13px] text-text-primary/50">
          We don&apos;t hold a profile for this player yet — FPL added him more
          recently than our last import. Replacements will appear once he is in.
        </p>
      </section>
    );
  } else if (result.state === "unavailable") {
    body = (
      <section
        className="mt-8 border-t border-text-primary/[0.08] pt-6"
        aria-busy={isStale}
      >
        <p className="text-[13px] text-text-primary/50">
          We couldn&apos;t load replacements just now — the squad behind them
          didn&apos;t come back. Choose him again in a moment.
        </p>
      </section>
    );
  } else {
    body = (
      <div aria-busy={isStale}>
        <FplReplacementPanel
          replacements={result.replacements}
          request={{
            elementId: selectedElementId,
            gameweek:
              rawGameweek === null ? null : Number.parseInt(rawGameweek, 10),
            stretchStep: rawStretch,
          }}
          params={{
            // Carried so the reach toggle's links keep the gameweek. Parsed
            // from the raw param rather than from the squad, because the
            // latter is the CLAMPED value and writing it back would silently
            // rewrite `?gw=99` to `?gw=3` on the next click.
            gw: rawGameweek === null ? null : Number.parseInt(rawGameweek, 10),
            st: step,
          }}
        />
      </div>
    );
  }

  return (
    <div
      ref={scrollTargetRef}
      // THE SCROLL MARGIN IS COMPUTED FROM THE HEADER'S OWN TOKENS, not from a
      // measured 7rem, because the sticky wrapper's height is not constant:
      // `app/layout.tsx` sticks the ticker and the header together, and the
      // ticker collapses to zero when there are no fixtures to show. A margin
      // tuned to today's empty ticker would tuck the table's heading under the
      // bar the day one comes back. Budgeting for the ticker being PRESENT
      // costs 40px of extra clearance when it is not, which nobody will
      // notice; getting it the other way round hides the heading.
      className="scroll-mt-[calc(var(--spacing-wc-ticker)+var(--spacing-header-desktop)+1rem)]"
    >
      {body}
    </div>
  );
}

/** Reserves roughly a ten-row table so the page does not jump as it lands. */
function ReplacementsSkeleton() {
  return (
    <div
      className="mt-8 animate-pulse border-t border-text-primary/[0.08] pt-6 motion-reduce:animate-none"
      aria-busy="true"
    >
      <div className="h-[56px] w-[280px] rounded-[10px] bg-text-primary/[0.03]" />
      <div className="mt-6 h-[320px] rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.015]" />
    </div>
  );
}
