import type { Metadata } from "next";
import { Suspense } from "react";
import { FplChipRail } from "@/components/fantasy/fpl-chip-rail";
import { FplDeadline } from "@/components/fantasy/fpl-deadline";
import { FplGameweekPanel } from "@/components/fantasy/fpl-gameweek-panel";
import { FplGameweekSwitcher } from "@/components/fantasy/fpl-gameweek-switcher";
import { FplManagerBar } from "@/components/fantasy/fpl-manager-bar";
import { FplPitch } from "@/components/fantasy/fpl-pitch";
import { FplRetryButton } from "@/components/fantasy/fpl-retry-button";
import { FplSquadBench, FplSquadXI } from "@/components/fantasy/fpl-squad-layout";
import { FplSquadNotes } from "@/components/fantasy/fpl-squad-notes";
import { FplStateNotice } from "@/components/fantasy/fpl-state-notice";
import { FplTransfersPanel } from "@/components/fantasy/fpl-transfers-panel";
import { FplReplacementPanel } from "@/components/fantasy/replacements/replacement-panel";
import { getProfile } from "@/lib/auth/dal";
import {
  findFplSquadPlayer,
  getFplReplacements,
  getFplSquad,
  type FplSquad,
} from "@/lib/queries/fpl-team";
import { parseStretchStep } from "@/lib/utils/fpl-replacements";

/**
 * The signed-in manager's FPL squad.
 *
 * FIVE STATES, FOUR OF WHICH ARE NOT THE PITCH — and getting those right is
 * most of this page. `getFplSquad` returns a discriminated union rather than a
 * nullable squad precisely so they cannot be collapsed into "something went
 * wrong": only ONE of them is a failure.
 *
 *   no manager id   settled here, before any fetch — nothing to look up
 *   not_locked      the deadline hasn't passed; FPL won't serve picks yet
 *   unknown_manager the saved id isn't a real entry
 *   unavailable     FPL didn't answer — the only actual error
 *   ok              the pitch
 *
 * THE PITCH IS CAPPED BY HEIGHT, NOT WIDTH. It is a 400:734 portrait now that
 * the bench band is part of it, so width is what makes it tall: a flat 620px
 * cap rendered it over a thousand pixels tall and pushed everything below it
 * off the fold. `(100dvh − 14rem) × 0.545` is the width whose derived height
 * fits what is left after the header, the summary bar and the gaps; the 560px
 * cap stops it growing absurd on a tall monitor and the 420px floor stops the
 * cards becoming illegible on a short one. The 0.545 is 400/734 and MUST be
 * updated if the pitch's aspect ratio changes.
 *
 * Widening the page does not mean a bigger pitch — the room goes to the columns
 * beside it, which is what they are now filled with. That is the argument for
 * the wider container in layout.tsx.
 *
 * STREAMING: the shell paints immediately and everything that needs FPL is
 * inside one `<Suspense>`. It is one boundary rather than three because the
 * summary bar, the pitch and the side panels all come from the same await —
 * splitting them would add boundaries without adding parallelism, and would
 * make the page assemble in visible stages.
 *
 * `export const dynamic = "force-dynamic"` is NOT available here: `cacheComponents`
 * in next.config.ts rejects the route segment config outright. Suspense is the
 * mechanism, and it is sufficient.
 *
 * noindex: this is one user's private team. `proxy.ts` gates the route on a
 * session, so a crawler would only ever see the sign-in redirect anyway.
 */
export const metadata: Metadata = {
  title: "Your team | FlickStat Fantasy",
  robots: { index: false },
};

/** The route's URL contract. `gw` gameweek, `sel` selection, `st` reach step. */
interface SearchParams {
  gw?: string;
  sel?: string;
  st?: string;
}

/**
 * The replacement table, in its OWN Suspense boundary, awaiting the search
 * params for itself.
 *
 * THIS SEPARATION IS THE LOAD-BEARING PART OF THE FEATURE, and it is worth
 * being explicit about why, because the obvious implementation is wrong in a
 * way that only shows up in the browser.
 *
 * `Squad` awaits `searchParams` to read `gw`. If it also read `sel`, then
 * every selection — every click on a player — would re-run `Squad`, re-suspend
 * the boundary around it, and drop the whole page back to the skeleton before
 * repainting the identical pitch. The squad would flash on every click.
 *
 * So `sel` is never read up there. The PROMISE is passed down here, this
 * component awaits it inside its own boundary, and a selection change
 * re-renders this subtree alone: the pitch above it never suspends, because
 * nothing it rendered depended on the value that changed.
 *
 * It takes the assembled squad as a prop rather than re-fetching it, so there
 * is no second FPL call and no chance of the table describing a different
 * gameweek from the pitch above it.
 */
async function Replacements({
  searchParams,
  squad,
}: {
  searchParams: Promise<SearchParams>;
  squad: FplSquad;
}) {
  const { gw, sel, st } = await searchParams;

  // `parseInt` on junk yields NaN, which `findFplSquadPlayer` will not match,
  // so `?sel=banana` renders nothing rather than erroring — the same treatment
  // `?gw=banana` already gets.
  const selected = sel === undefined ? null : Number.parseInt(sel, 10);
  if (selected === null || !Number.isFinite(selected)) return null;

  const outgoing = findFplSquadPlayer(squad, selected);

  // Not one of the fifteen. A hand-edited id, or a link from another gameweek
  // whose squad was different. Nothing to say about it.
  if (!outgoing) return null;

  // In the squad, but our nightly ingest has never met him — no position and
  // no price, so there is no list to build. Said plainly rather than rendered
  // as an empty table, which would look like a failure.
  if (!outgoing.isKnown) {
    return (
      <section className="mt-8 border-t border-text-primary/[0.08] pt-6">
        <p className="text-[13px] text-text-primary/50">
          We don&apos;t hold a profile for this player yet — FPL added him more
          recently than our last import. Replacements will appear once he is in.
        </p>
      </section>
    );
  }

  const step = parseStretchStep(st);
  const replacements = await getFplReplacements(squad, selected, step);
  if (!replacements) return null;

  return (
    <FplReplacementPanel
      replacements={replacements}
      params={{
        // Carried so every link the panel builds keeps the gameweek. Parsed
        // from the raw param rather than taken from `squad.gameweek.id`: the
        // latter is the CLAMPED value, and writing it back into the URL would
        // silently rewrite `?gw=99` to `?gw=3` on the next click.
        gw: gw === undefined ? null : Number.parseInt(gw, 10),
        sel: selected,
        st: step,
      }}
    />
  );
}

/** Reserves roughly a ten-row table so the page does not jump as it lands. */
function ReplacementsFallback() {
  return (
    <div className="mt-8 animate-pulse border-t border-text-primary/[0.08] pt-6 motion-reduce:animate-none">
      <div className="h-[56px] w-[280px] rounded-[10px] bg-text-primary/[0.03]" />
      <div className="mt-6 h-[320px] rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.015]" />
    </div>
  );
}

const PITCH_WIDTH =
  "mx-auto w-full max-w-[560px] lg:max-w-[min(560px,max(420px,calc((100dvh-14rem)*0.545)))]";

async function Squad({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // Inside the boundary on purpose — see the note on the default export.
  // `Number.parseInt` on junk yields NaN, which `assemble` treats as "no
  // preference", so `?gw=banana` renders the current gameweek rather than
  // erroring. Out-of-range numbers are clamped there too.
  // ONLY `gw` IS READ HERE. Reading `sel` at this level would make every
  // selection re-run this component and re-suspend the boundary around it,
  // flashing the whole pitch back to its skeleton on each click. The promise
  // itself is forwarded to `Replacements`, which awaits it inside its own
  // boundary. See the note on that component.
  const { gw } = await searchParams;
  const gameweek = gw === undefined ? undefined : Number.parseInt(gw, 10);

  const profile = await getProfile();
  const managerId = profile?.fpl_manager_id ?? null;

  // Settled before any request: there is nothing to fetch without an id, and
  // this is the most common way to arrive here for the first time.
  if (!managerId) {
    return (
      <FplStateNotice
        eyebrow="Not connected"
        title="Link your FPL team"
        body="Add your team ID once and your squad shows up here every gameweek — on the pitch, with fixtures, flags and chips."
        cta={{ href: "/fantasy/connect", label: "Connect your FPL team" }}
      />
    );
  }

  const result = await getFplSquad(managerId, gameweek);

  if (result.state === "unknown_manager") {
    return (
      <FplStateNotice
        variant="alert"
        eyebrow="Team not found"
        title="FPL doesn't recognise that team ID"
        body={`We looked up team ${managerId} and Fantasy Premier League has no such entry. It is almost always a digit out — the ID is the number in your team's URL.`}
        cta={{ href: "/fantasy/connect", label: "Update your team ID" }}
      />
    );
  }

  if (result.state === "not_locked") {
    return (
      <FplStateNotice
        eyebrow="Waiting on the deadline"
        title={`${result.gameweek.name} hasn't locked yet`}
        body="FPL only publishes a squad once its deadline passes — until then your team is still yours to change. It appears here the moment it locks."
      >
        <FplDeadline deadline={result.gameweek.deadline_time} />
      </FplStateNotice>
    );
  }

  if (result.state === "unavailable") {
    return (
      <FplStateNotice
        variant="alert"
        eyebrow="Couldn't reach FPL"
        title="Fantasy Premier League didn't answer"
        body="Your team is fine — we just couldn't read it. This is usually over in a moment, particularly around a deadline when everyone is hitting FPL at once."
      >
        <FplRetryButton />
      </FplStateNotice>
    );
  }

  const { squad } = result;
  const allPlayers = [...squad.xi, ...squad.bench];

  return (
    <>
      <FplManagerBar squad={squad} />

      <div className="mt-4 grid grid-cols-1 items-start gap-4 md:mt-6 lg:grid-cols-[1fr_minmax(0,560px)_1fr] lg:gap-6">
        {/* Side panels are ordered for the NARROW case as well as the wide one:
            below `lg` the three tracks stack, and the gameweek numbers are the
            better thing to meet directly under the pitch than a flag list. */}
        <div className="order-2 lg:order-none">
          <FplGameweekPanel squad={squad} />
          {/* Directly under the gameweek numbers, because a transfer hit is one
              of them — it comes straight off the score in the panel above. */}
          <FplTransfersPanel squad={squad} />
        </div>

        <div className={`order-1 lg:order-none ${PITCH_WIDTH}`}>
          {/* Inside the pitch column rather than above the whole grid, so it
              tracks the pitch's width at every breakpoint instead of spanning
              the side panels — the thing it steps through is the squad. */}
          <FplGameweekSwitcher
            current={squad.gameweek.id}
            latest={squad.latestGameweekId}
          />
          <FplPitch
            bench={
              <FplSquadBench
              bench={squad.bench}
              showPoints={squad.summary.hasLivePoints}
              selectable
            />
            }
          >
            <FplSquadXI
              xi={squad.xi}
              showPoints={squad.summary.hasLivePoints}
              selectable
            />
          </FplPitch>
          <p className="mt-2 text-center font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/30">
            {squad.formation}
          </p>
        </div>

        <div className="order-3 lg:order-none">
          {/* All fifteen, not just the eleven — a flagged substitute is exactly
              the one you need to know about before the deadline. */}
          <FplSquadNotes players={allPlayers} />
        </div>
      </div>

      <div className="mt-4 md:mt-6">
        <FplChipRail chips={squad.chips} activeChip={squad.activeChip} />
      </div>

      {/* A SECOND, NESTED BOUNDARY — see the note on `Replacements`. The whole
          point is that this one, and only this one, re-renders when the
          selection changes. `key` on the selection would force the fallback on
          every switch; leaving it off lets React keep the previous table on
          screen while the next one streams in, which reads as the table
          updating rather than as the page reloading. */}
      <Suspense fallback={<ReplacementsFallback />}>
        <Replacements searchParams={searchParams} squad={squad} />
      </Suspense>
    </>
  );
}

/**
 * Reserves the shape of the loaded page so nothing jumps when the squad lands.
 *
 * The pitch's box is reserved by aspect ratio rather than a pixel height,
 * because its height is derived from a width that is itself viewport-dependent
 * — a fixed height here would be right at exactly one screen size.
 */
function SquadFallback() {
  return (
    <div className="animate-pulse">
      <div className="h-[152px] rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015]" />
      <div className="mt-4 grid grid-cols-1 items-start gap-4 md:mt-6 lg:grid-cols-[1fr_minmax(0,560px)_1fr] lg:gap-6">
        <div className="hidden h-[220px] rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] lg:block" />
        <div className={PITCH_WIDTH}>
          <div
            className="rounded-[14px] border border-text-primary/[0.04] bg-text-primary/[0.015]"
            style={{ aspectRatio: "400 / 734" }}
          />
        </div>
        <div className="hidden h-[220px] rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] lg:block" />
      </div>
    </div>
  );
}

/**
 * THE SEARCH PARAMS PROMISE IS PASSED IN UNAWAITED, AND THAT IS LOAD-BEARING.
 *
 * `searchParams` is uncached data. Awaiting it here — outside the boundary —
 * makes the whole route block on it before anything can paint, which
 * `cacheComponents` rejects outright at build time:
 *
 *   Error: Route "/fantasy/team": Uncached data was accessed outside of
 *   <Suspense>. This delays the entire page from rendering.
 *
 * So the promise crosses the boundary and is awaited by `Squad`, where the
 * fallback is already covering the wait. This is the same reason the page
 * cannot use `export const dynamic = "force-dynamic"` — Suspense is the
 * mechanism here, and it has to actually contain every uncached read.
 */
export default function FantasyTeamPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <div className="py-6 md:py-8">
      <Suspense fallback={<SquadFallback />}>
        <Squad searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
