"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useIsDesktop } from "@/components/ui/use-media-query";
import { parseStretchStep } from "@/lib/utils/fpl-replacements";
import { useSharedAffordable } from "./affordable-cache";
import {
  fetchStretch,
  type AffordableResult,
  type StretchResult,
} from "./player-replace-api";
import { FplReplacementPanel } from "./replacement-panel";
import { FplReplacementsDrawer } from "./replacements-drawer";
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
 * So the selection is state, and the server is reached through
 * `/api/fantasy/player-replace` — one request per band, each answering with
 * the WHOLE band (see `player-replace-api.ts`). The separation the old
 * Suspense boundary bought is preserved by construction:
 * nothing on the server depends on the selection any more, so the pitch above
 * cannot re-suspend when it changes. It could not even if it wanted to.
 *
 * `gw` AND `st` ARE STILL READ FROM THE URL, and still belong there — both
 * describe the view rather than the viewer, so both should survive a share and
 * a refresh. They are inputs to the fetches here: a reach-step click fetches
 * the one new rung of the stretch band, without the selection — or the
 * affordable band — going anywhere.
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
 * PHONES ONLY, SINCE THE WORKSPACE (Phase 4 of the revamp plan).
 *
 * From `lg` up the full list is the replacements workspace (`workspace/`),
 * opened from the player rail in place of the team view. The inline table
 * this used to render under the pitch — and the scroll-into-view that took
 * the reader down to it — are gone. Below `lg` it is still the drawer, opened
 * from the dossier sheet's button; Phase 5 replaces the drawer's body with the
 * workspace's lens table.
 */
export function FplReplacementsSection() {
  const { selectedElementId, replacementsRequested, replacementsRequestId } =
    useFplSelection();
  const searchParams = useSearchParams();
  const isDesktop = useIsDesktop();

  // ── Whether the mobile drawer is showing ──
  //
  // DERIVED FROM THE REQUEST ID RATHER THAN HELD AS A BOOLEAN, which is the
  // second use that count was built for. `replacementsRequested` must stay
  // true after the drawer is dismissed — the rows stay in the band caches, so
  // re-pressing the sheet's button should re-open a populated table rather
  // than refetch one. A plain `open` boolean cannot distinguish "dismissed"
  // from "asked again", because the second press does not change it. The id
  // does change, so recording WHICH request was dismissed answers both.
  //
  // It resets for free: `toggle` sets the id back to 0 on every new selection,
  // so choosing another player closes this without anything here watching for
  // it.
  const [closedFor, setClosedFor] = useState(0);
  const closeDrawer = useCallback(
    () => setClosedFor(replacementsRequestId),
    [replacementsRequestId],
  );

  // `gw` as the URL states it, so `?gw=99` resolves the same way here as it
  // does for the pitch (clamped on the server). Junk is "no preference" —
  // sent as no `gw` at all, which is how `?gw=banana` renders the current
  // gameweek rather than erroring.
  const gameweek = parseGameweek(searchParams.get("gw"));
  const step = parseStretchStep(searchParams.get("st") ?? undefined);
  // Carried so the reach toggle's links keep the gameweek. From the URL rather
  // than from the squad, because the latter is the CLAMPED value and writing
  // it back would silently rewrite `?gw=99` to `?gw=3` on the next click.
  const params = { gw: gameweek, st: step };

  // ── Two caches, because there are two requests ──
  //
  // `band=affordable` does not depend on the reach step, so its key leaves `st`
  // out: a reach-toggle click asks for ONE new rung and the table above it is
  // not refetched. Each rung is its own entry, so going back to a rung already
  // seen is a re-render rather than a request.
  //
  // KEYS ARE COMPARED DURING RENDER, so "are we waiting?" is answered on the
  // first render after a change rather than an effect later. A separate
  // `isLoading` flag set inside the effect was a real bug here once: effects
  // run after paint, so the first click rendered once with nothing to show and
  // the click visibly did nothing for a frame.
  const affordableKey = `${selectedElementId}|${gameweek ?? ""}`;
  const stretchKey = `${affordableKey}|${step}`;

  const affordable = useBandCache<AffordableResult>(affordableKey);
  const stretch = useBandCache<StretchResult>(stretchKey);

  const affordableLoad = affordable.load;
  // THE AFFORDABLE BAND IS SHARED with the player rail, which asks for it the
  // moment a player is selected (its "Suggested in" list). Same promise, so
  // pressing for the full list costs no second request. See `affordable-cache`.
  const sharedAffordable = useSharedAffordable();
  useEffect(() => {
    // THE GUARD THAT ACTUALLY SAVES THE REQUESTS. The one in the render below
    // only stops the skeleton appearing; without this one the fetch still
    // fires on every selection and the gate is decoration.
    if (selectedElementId === null || !replacementsRequested || isDesktop !== false) return;
    // The signal is unused on purpose: a shared request must not be aborted by
    // one of its consumers. A superseded answer lands under its own key.
    return affordableLoad(() => sharedAffordable(selectedElementId, gameweek));
    // `replacementsRequestId` is a dependency so a second press retries a band
    // that failed; a band already held is not refetched by it.
  }, [
    selectedElementId,
    replacementsRequested,
    replacementsRequestId,
    isDesktop,
    gameweek,
    affordableLoad,
    sharedAffordable,
  ]);

  const stretchLoad = stretch.load;
  useEffect(() => {
    if (selectedElementId === null || !replacementsRequested || isDesktop !== false) return;
    // In parallel with the affordable request on the first press, and on its
    // own after a reach-toggle click.
    return stretchLoad((signal) =>
      fetchStretch(selectedElementId, gameweek, step, signal),
    );
  }, [
    selectedElementId,
    replacementsRequested,
    replacementsRequestId,
    isDesktop,
    gameweek,
    step,
    stretchLoad,
  ]);

  // Nothing until it has been asked for, and NOTHING ON A DESKTOP AT ALL: from
  // `lg` up the full list is the replacements workspace (`workspace/`), opened
  // from the rail. The inline table that used to sit below the pitch, and the
  // scroll that took the reader down to it, are gone. Phone-sized screens keep
  // the drawer below until Phase 5 gives it the workspace's lenses.
  //
  // `isDesktop !== false`, so the not-yet-known first render draws nothing
  // rather than guessing — nothing here renders before a tap anyway.
  if (
    selectedElementId === null ||
    !replacementsRequested ||
    isDesktop !== false
  ) {
    return null;
  }

  // Deselecting does NOT clear the caches, which is why re-opening the same
  // player is instant: his bands are still held under the same keys, so they
  // are on screen for the first render and no request goes out at all.
  const isStale = affordable.isStale;
  const result: AffordableResult | null = affordable.failed
    ? { state: "unavailable" }
    : affordable.shown;
  const okAffordable = result !== null && result.state === "ok" ? result.data : null;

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
        // `lg:` chrome, for the same reason `FplReplacementPanel`'s is: this
        // rule and margin separate the block from the chip rail ABOVE IT on the
        // page. In the drawer there is nothing above it but a header that has
        // its own border, and a stray rule across the top of an error message
        // reads as a broken layout on top of a failed read.
        className="lg:mt-8 lg:border-t lg:border-text-primary/[0.08] lg:pt-6"
        aria-busy={isStale}
      >
        <p className="text-[13px] text-text-primary/50">
          We don&apos;t hold a profile for this player yet — FPL added him more
          recently than our last import. Replacements will appear once he is in.
        </p>
      </section>
    );
  } else if (okAffordable === null) {
    // `unavailable`, or `signed_out` — which the route gate makes unreachable
    // from this page, and which reads the same to someone who sees it.
    body = (
      <section
        // `lg:` chrome, for the same reason `FplReplacementPanel`'s is: this
        // rule and margin separate the block from the chip rail ABOVE IT on the
        // page. In the drawer there is nothing above it but a header that has
        // its own border, and a stray rule across the top of an error message
        // reads as a broken layout on top of a failed read.
        className="lg:mt-8 lg:border-t lg:border-text-primary/[0.08] lg:pt-6"
        aria-busy={isStale}
      >
        <p className="text-[13px] text-text-primary/50">
          We couldn&apos;t load replacements just now — the squad behind them
          didn&apos;t come back. Choose him again in a moment.
        </p>
      </section>
    );
  } else {
    // The stretch band's own state. Its rows may be the previous rung's while
    // the asked-for one loads — but only ANOTHER RUNG FOR THE SAME PLAYER AND
    // GAMEWEEK. Another player's stretch rows under this player's heading
    // would be the wrong list; a skeleton is honest about the wait. A failure,
    // or an answer that is not a band, reads as "couldn't load this reach"
    // under a table that DID load.
    const stretchShown =
      stretch.shownFor?.startsWith(`${affordableKey}|`) === true
        ? stretch.shown
        : null;
    const stretchBand =
      stretchShown !== null && stretchShown.state === "ok"
        ? stretchShown.data.band
        : null;
    const stretchFailed =
      stretch.failed ||
      (stretch.current !== null && stretch.current.state !== "ok");

    body = (
      <FplReplacementPanel
        affordable={okAffordable}
        affordableIsStale={isStale}
        stretch={{
          band: stretchBand,
          isStale: stretch.isStale,
          failed: stretchFailed,
        }}
        stretchStep={step}
        params={params}
      />
    );
  }

  // ── Where that body goes ──
  //
  // ONE `body`, TWO DESTINATIONS, AND THIS IS A JS BRANCH ON PURPOSE.
  //
  // §0.4 of the plan says layout is decided in CSS. Two things make this the
  // exception rather than a breach of it:
  //
  //   1. The drawer PORTALS to `document.body`, so no ancestor's `lg:hidden`
  //      reaches it — CSS cannot express "this panel is mobile-only". Same
  //      structural reason the dossier sheet branches.
  //   2. NOTHING HERE RENDERS BEFORE A TAP. This whole component returns null
  //      until `replacementsRequested`, which only becomes true when someone
  //      presses a button — long after hydration. So `isDesktop` is never
  //      `null` at the moment it is read, and there is no first-render guess
  //      to get wrong.
  //
  // RENDERING `body` TWICE AND HIDING ONE WOULD BE THE CSS-PURE VERSION AND IS
  // THE WRONG TRADE HERE. It was right for the dossier — a few hundred bytes
  // of markup. This is twenty rows across thirty columns with two trend charts
  // apiece, and every table is a client component holding its own sort and
  // paging state: two copies would mean sorting the hidden one did nothing to
  // the visible one the moment a resize swapped them.
  return (
    <FplReplacementsDrawer
      open={replacementsRequestId > 0 && closedFor !== replacementsRequestId}
      onClose={closeDrawer}
      // Only the `ok` result has a budget to put in the header; the other
      // three outcomes get a plain title.
      replacements={okAffordable}
      stretchStep={step}
      params={params}
    >
      {/* THE ID LIVES ON THE DRAWER'S BODY, so the sheet button's
          `aria-controls="replacements"` resolves to something on screen. */}
      <div id="replacements">{body}</div>
    </FplReplacementsDrawer>
  );
}

/** `?gw=` as a positive integer, or null for "the current gameweek". */
export function parseGameweek(raw: string | null): number | null {
  if (raw === null) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * One band's answers, kept by key for the life of the page.
 *
 * WHAT IT HOLDS AND WHAT IT DOES NOT. Settled answers — `ok`, `none`,
 * `unknown_player` — are kept, so revisiting a key is a re-render and no
 * request. A FAILURE is not kept as an answer, only noted against its key: the
 * next time the effect runs for that key (another press, or navigating away
 * and back) it is asked again. The dossier's cache drops failures for the same
 * reason.
 *
 * THE PREVIOUS ANSWER STAYS ON SCREEN WHILE THE NEXT ONE LOADS. `shown` falls
 * back to the last key that resolved, flagged `isStale`, which reads as the
 * table updating rather than the page reloading — and only the first load of a
 * session gets a skeleton.
 *
 * THE CACHE IS STATE FOR RENDERING AND A REF FOR THE EFFECT. Render must not
 * read a ref, and an effect that read the state would have to list it as a
 * dependency and re-run on every answer that lands. Both are written together,
 * and only from the fetch callback.
 */
function useBandCache<R extends { state: string }>(key: string) {
  const [cache, setCache] = useState<ReadonlyMap<string, R>>(() => new Map());
  const held = useRef(new Map<string, R>());
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [shownKey, setShownKey] = useState<string | null>(null);

  const current = cache.get(key) ?? null;
  // Adjusted during render — the documented way to follow a changing input —
  // so the frame a key resolves is already the frame it becomes the fallback.
  if (current !== null && shownKey !== key) setShownKey(key);

  const failed = current === null && failedKey === key;
  const shown =
    current ??
    (failed || shownKey === null ? null : (cache.get(shownKey) ?? null));

  /**
   * Start the request for `key` unless it is already held. Returns the
   * effect's cleanup, which aborts it: a superseded request must neither land
   * nor keep a connection open.
   */
  const load = useCallback(
    (fetcher: (signal: AbortSignal) => Promise<R>) => {
      if (held.current.has(key)) return undefined;

      const controller = new AbortController();
      fetcher(controller.signal)
        .then((result) => {
          if (result.state === "unavailable" || result.state === "signed_out") {
            setFailedKey(key);
            return;
          }
          held.current.set(key, result);
          setCache(new Map(held.current));
        })
        .catch(() => {
          // An abort is a superseded request, not a failure — nothing to say.
          if (!controller.signal.aborted) setFailedKey(key);
        });

      return () => controller.abort();
    },
    [key],
  );

  return {
    /** The answer for exactly this key, or null. */
    current,
    /** What to draw: this key's answer, else the last one that resolved. */
    shown,
    /** The key `shown` belongs to. */
    shownFor: current !== null ? key : shown !== null ? shownKey : null,
    /** `shown` is not this key's answer yet, and nothing has failed. */
    isStale: current === null && !failed,
    /** This key's request failed and has not been retried yet. */
    failed,
    load,
  };
}

/** Reserves roughly a ten-row table so the page does not jump as it lands. */
function ReplacementsSkeleton() {
  return (
    <div
      // Same `lg:` chrome as the outcomes it stands in for — see the note on
      // the error branches above. A skeleton that reserves a different shape
      // from the thing replacing it is the one bug a skeleton can have.
      className="animate-pulse motion-reduce:animate-none lg:mt-8 lg:border-t lg:border-text-primary/[0.08] lg:pt-6"
      aria-busy="true"
    >
      <div className="h-[56px] w-[280px] rounded-[10px] bg-text-primary/[0.03]" />
      <div className="mt-6 h-[320px] rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.015]" />
    </div>
  );
}
