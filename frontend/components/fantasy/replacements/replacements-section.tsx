"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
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
 */
export function FplReplacementsSection() {
  const { selectedElementId } = useFplSelection();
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
    if (selectedElementId === null) return;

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
  }, [selectedElementId, rawGameweek, rawStretch, requestKey]);

  if (selectedElementId === null) return null;

  // Deselecting does NOT clear `loaded`, which is why re-opening the same
  // player is instant: the key still matches, so his table is on screen for the
  // first render while the refetch confirms it behind him.
  const isStale = loaded === null || loaded.key !== requestKey;
  const result = loaded?.result ?? null;

  // Nothing to keep on screen yet, so this is the first load of the session.
  if (result === null || result.state === "none") {
    return isStale ? <ReplacementsSkeleton /> : null;
  }

  if (result.state === "unknown_player") {
    return (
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
  }

  if (result.state === "unavailable") {
    return (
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
  }

  return (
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
          // Carried so the reach toggle's links keep the gameweek. Parsed from
          // the raw param rather than from the squad, because the latter is the
          // CLAMPED value and writing it back would silently rewrite `?gw=99`
          // to `?gw=3` on the next click.
          gw: rawGameweek === null ? null : Number.parseInt(rawGameweek, 10),
          st: step,
        }}
      />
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
