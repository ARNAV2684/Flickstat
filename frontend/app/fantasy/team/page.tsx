import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TrendingUp } from "lucide-react";
import { FplDeadlineCard } from "@/components/fantasy/aside/fpl-deadline-card";
import { FplChipRail } from "@/components/fantasy/fpl-chip-rail";
import { FplDeadline } from "@/components/fantasy/fpl-deadline";
import {
  FplDeadlineBox,
  FplDeadlineStrip,
} from "@/components/fantasy/fpl-deadline-strip";
import { FplPitchLegend } from "@/components/fantasy/fpl-pitch-legend";
import {
  FplSquadAsOfNote,
  FplSubsTip,
} from "@/components/fantasy/fpl-pitch-notes";
import { FplPlayerRail } from "@/components/fantasy/rail/fpl-player-rail";
import { FplMatchPitchHeight } from "@/components/fantasy/rail/match-pitch-height";
import { FplAffordableCacheProvider } from "@/components/fantasy/replacements/affordable-cache";
import { FplMobileCompare } from "@/components/fantasy/compare/fpl-mobile-compare";
import {
  dossierSuggestions,
  flaggedStarters,
} from "@/components/fantasy/fpl-squad-signals";
import { FplDossierColumn } from "@/components/fantasy/dossier/dossier-column";
import { FplDossierProvider } from "@/components/fantasy/dossier/dossier-context";
import { FplGameweekPanel } from "@/components/fantasy/fpl-gameweek-panel";
import { FplGameweekSwitcher } from "@/components/fantasy/fpl-gameweek-switcher";
import { FplManagerBar } from "@/components/fantasy/fpl-manager-bar";
import { FplPitch } from "@/components/fantasy/fpl-pitch";
import { FplRetryButton } from "@/components/fantasy/fpl-retry-button";
import { FplSquadBench, FplSquadXI } from "@/components/fantasy/fpl-squad-layout";
// import { FplSquadNotes } from "@/components/fantasy/fpl-squad-notes";
import { FplStateNotice } from "@/components/fantasy/fpl-state-notice";
import {
  GRID_TRACKS,
  PANEL_WIDTH,
  PITCH_WIDTH,
} from "@/components/fantasy/fpl-team-grid";
import { FplTransfersPanel } from "@/components/fantasy/fpl-transfers-panel";
import { FplReplacementsSection } from "@/components/fantasy/replacements/replacements-section";
import { FplSelectionProvider } from "@/components/fantasy/replacements/selection-context";
import { SquadSkeleton } from "@/components/fantasy/skeletons/squad-skeleton";
import { FplTeamViews } from "@/components/fantasy/workspace/fpl-team-views";
import { FplWorkspace } from "@/components/fantasy/workspace/fpl-workspace";
import { getProfile } from "@/lib/auth/dal";
import { preloadSavedTeam } from "@/lib/queries/fpl-saved";
import { getFplSquad } from "@/lib/queries/fpl-team";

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
 * THE PITCH IS CAPPED BY HEIGHT, NOT WIDTH. It is a 400:468 portrait, bench
 * included, so width is what makes it tall. `PITCH_W` (`fpl-team-grid.ts`) is the
 * width whose derived height fits what is left after the header, the summary bar
 * and the gaps, with a floor for type size and two caps. It reads the ratio from
 * the pitch itself, so the two cannot disagree.
 *
 * Widening the page does not mean a bigger pitch — the room goes to the player
 * rail beside it and, at `xl`, the deadline/chips/recap column on its left.
 * That is the argument for the wider container in layout.tsx.
 *
 * TWO VIEWS UNDER ONE HEADER (desktop). The team view — aside, pitch, rail —
 * and the replacements workspace, swapped in place by `FplTeamViews`; both
 * are rendered here on the server and handed over as nodes. The whole layout
 * and flow are written up in docs/FANTASY_UI_UX.md §4–7.
 *
 * STREAMING: `SquadSkeleton` paints immediately, in the loaded page's own
 * layout, and everything that needs FPL is inside one `<Suspense>`. The skeleton
 * is at least a screen tall, so the site footer is never in view while the squad
 * loads. It is one boundary rather than three because the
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

/**
 * The route's URL contract. `gw` gameweek, `st` reach step — and nothing else.
 *
 * `sel` USED TO BE HERE AND WAS REMOVED ON PURPOSE. It named the selected
 * player, which meant the selection travelled in every link anyone shared: two
 * managers can own the same player, so a URL copied from one team opened on the
 * other with a player already ringed and a replacement list already open —
 * a choice that manager never made. The selection is React state now, in
 * `FplSelectionProvider`, and reaches the server through the
 * `/api/fantasy/player-replace` route. `gw` and `st` stay because they describe the
 * VIEW rather than the viewer and should survive a share.
 */
interface SearchParams {
  gw?: string;
  st?: string;
}

async function Squad({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // Inside the boundary on purpose — see the note on the default export.
  // `Number.parseInt` on junk yields NaN, which `assemble` treats as "no
  // preference", so `?gw=banana` renders the current gameweek rather than
  // erroring. Out-of-range numbers are clamped there too.
  // ONLY `gw` IS READ HERE, and no server component anywhere reads the
  // selection — it is client state now, so there is nothing on the server that
  // could re-suspend this boundary when it changes. That is the property the
  // old `?sel=` split was hand-built to preserve; it is structural now.
  const { gw } = await searchParams;
  const gameweek = gw === undefined ? undefined : Number.parseInt(gw, 10);

  // Started before the profile read, not after it, so the two run side by side.
  // The saved-team reads find the team from the session and need no manager id.
  preloadSavedTeam();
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
  // Only the (commented-out) squad notes read this.
  // const allPlayers = [...squad.xi, ...squad.bench];

  // WORKED OUT HERE, ON THE SERVER, and handed to the client components as
  // ids and strings — the squad itself never crosses into the bundle. One
  // definition of "flagged" (fpl-squad-signals.ts) feeds the strip's count,
  // the dossier's suggestions and the badge on every pitch card.
  const flagged = flaggedStarters(squad.xi);
  const suggestions = dossierSuggestions(squad.xi, squad.bench);
  const activeChipLabel = squad.activeChip
    ? (squad.chips.find((c) => c.name === squad.activeChip)?.label ??
      squad.activeChip)
    : null;
  const chipsAvailable = squad.chips.filter(
    (c) => c.status === "available",
  ).length;

  return (
    <>
      <FplManagerBar
        squad={squad}
        // From `lg` up the countdown sits in the bar itself; the strip below
        // carries it on smaller screens.
        deadline={<FplDeadlineBox nextDeadline={squad.nextDeadline} />}
      />

      {/* At `xl` the same link sits in "Before the deadline", beside the bank. */}
      <Link
        href="/fantasy/fpl-price-changes?view=squad"
        className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-label-small text-text-primary/70 transition-colors hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 lg:min-h-9 xl:hidden"
      >
        <TrendingUp aria-hidden="true" className="size-4" />
        Price changes: who in your squad could rise or fall tonight
      </Link>

      {/* BELOW `lg` ONLY. On a desktop its four facts are split between the
          bar's deadline box and the left aside (bank and flagged starters in
          "Before the deadline", chips in the chip list). On a phone there is
          no aside, so the strip stays exactly as it was. */}
      <div className="lg:hidden">
        <FplDeadlineStrip
          nextDeadline={squad.nextDeadline}
          bank={squad.summary.bank}
          activeChipLabel={activeChipLabel}
          chipsAvailable={chipsAvailable}
          flagged={flagged}
        />
      </div>

      {/* THE CHIP RAIL IS PART OF THE HEADER ON A PHONE. On a desktop the
          chips are the left aside's "Chips" card instead, so this is the only
          full rail on the page and it is `lg:hidden`. */}
      <div className="mt-4 lg:hidden">
        <FplChipRail chips={squad.chips} activeChip={squad.activeChip} gameweek={squad.gameweek.id} />
      </div>

      {/* THE TEAM VIEW OR THE REPLACEMENTS WORKSPACE. Both are rendered here,
          on the server, and handed to a client switch — see `FplTeamViews`.
          The header above them stays put in both. */}
      <FplTeamViews
        workspace={<FplWorkspace squad={squad} />}
        team={
      /* THREE COLUMNS AT `xl`, TWO AT `lg`, ONE BELOW.

            xl   aside ASIDE_W │ pitch PITCH_W │ rail minmax(320px, 1fr)
            lg   pitch PITCH_W │ rail — the aside's two panels sit below both
            <lg  pitch, then the mobile "Gameweek & transfers" disclosure

          THE PITCH TRACK IS STILL THE PITCH'S OWN WIDTH (`PITCH_W`), never a
          fraction: the pitch is sized by viewport HEIGHT and its own
          aspect is load-bearing, so the track must fit it exactly. Every
          remaining pixel goes to the rail, floored at 320px — its stat tiles
          pair up or stack by the rail's own width, so 320 still reads.

          SOURCE ORDER IS PITCH, RAIL, ASIDE — the reading order on a phone and
          for a screen reader. The xl columns are placed explicitly
          (`col-start` + `row-start-1`) rather than re-ordered, so the DOM
          never has to lie about what comes first.

          THE RAIL IS AT LEAST AS TALL AS THE PITCH — top level with the
          gameweek switcher, bottom level with the bench — and grows when a
          player needs more. THE PAGE IS THE ONLY THING THAT SCROLLS: the rail
          used to scroll inside itself, which put two scrollbars side by side.
          While it is the longer of the two, the pitch column sticks and waits
          for it. `FplMatchPitchHeight` measures both, from the `data-fpl-*`
          marks on this grid, the pitch column and the pitch. */
      <div
        data-fpl-team-grid
        className="mt-4 grid grid-cols-1 items-start gap-4 md:mt-6 lg:grid-cols-[var(--fpl-pitch-w)_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[var(--fpl-aside-w)_var(--fpl-pitch-w)_minmax(320px,1fr)] xl:gap-4 min-[1400px]:gap-6"
        // Through a custom property rather than inlined into the arbitrary
        // class: the expression carries commas and nested functions, and
        // Tailwind's bracket syntax would need every space escaped. This also
        // keeps `PITCH_W` the single definition, shared with the pitch itself.
        style={GRID_TRACKS}
      >
        {/* STUCK UNDER THE SITE HEADER, OR HIGHER IF THE SCREEN IS TOO SHORT
            for the whole pitch: then the bench's edge is what stays on screen,
            and the gameweek switcher goes under the header. */}
        <div
          data-fpl-pitch-col
          className={`${PITCH_WIDTH} lg:data-stick:sticky lg:data-stick:top-[min(var(--spacing-header-desktop)+1rem,100dvh-var(--fpl-rail-h)-1rem)] xl:col-start-2 xl:row-start-1`}
        >
          {/* "Why isn't my transfer here?" — answered above the squad, and
              only in the week it applies. */}
          <FplSquadAsOfNote
            gameweek={squad.gameweek.id}
            latest={squad.latestGameweekId}
            nextDeadline={squad.nextDeadline}
            awaiting={squad.awaiting}
          />
          {/* Inside the pitch column rather than above the whole grid, so it
              tracks the pitch's width at every breakpoint instead of spanning
              the side panels — the thing it steps through is the squad. */}
          <FplGameweekSwitcher
            current={squad.gameweek.id}
            latest={squad.latestGameweekId}
          />
          {/* The box the rail's height is measured against. */}
          <div data-fpl-pitch>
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
          </div>
          {/* Formation at reading contrast and size (§11: it was 11px at 30%),
              with the subs explanation the bench's new order labels point at. */}
          <p className="mt-2 text-center text-eyebrow text-text-primary/60">
            {squad.formation} · tap a player for his numbers
          </p>
          <FplSubsTip />
          {/* Directly under the fifteen cards whose cells it
              explains. Centred to match the formation line above it. */}
          <div className="mt-3 flex justify-center">
            <FplPitchLegend />
          </div>
        </div>

        <div className={`${PANEL_WIDTH} xl:col-start-3 xl:row-start-1`}>
          {/* Desktop: the player rail, the pitch's height or taller. The
              resolved gameweek, so the rail describes the same week as the
              pitch even for `?gw=99`. */}
          <FplMatchPitchHeight className="hidden lg:flex lg:min-h-[var(--fpl-rail-h)] lg:flex-col">
            <FplPlayerRail
              gameweek={squad.gameweek.id}
              suggestions={suggestions}
              bank={squad.summary.bank}
            />
          </FplMatchPitchHeight>

          {/* Mobile: the dossier bottom sheet and the "Gameweek & transfers"
              disclosure. `desktop={false}` — on a desktop the rail and the
              aside replace that column. See `dossier-column.tsx`. */}
          <FplDossierColumn
            desktop={false}
            gameweek={squad.gameweek.id}
            // The phone's "Gameweek & transfers" disclosure shows the same
            // recap panel as the desktop aside, transfers included: the bar
            // above it already carries the score, rank and value the full
            // panel repeated.
            gameweekFull={<FplGameweekPanel squad={squad} variant="recap" />}
            gameweekCompact={<FplGameweekPanel squad={squad} variant="compact" />}
            transfersFull={null}
            transfersCompact={
              <FplTransfersPanel squad={squad} variant="compact" />
            }
            suggestions={suggestions}
          />

          {/* All fifteen, not just the eleven — a flagged substitute is exactly
              the one you need to know about before the deadline.
              PERMANENTLY COMMENTED OUT (§7.4 of FPL_PLAYER_DOSSIER_PLAN.md).
              The flag list it existed for now lives in the dossier's signals
              strip, which is the only place FPL's `news` string is readable. */}
          {/* <FplSquadNotes players={allPlayers} /> */}
        </div>

        {/* THE LEFT ASIDE, desktop only: two panels, split by tense. What can
            still be done before the deadline, then what happened this week. At
            `xl` it is the first column; from `lg` to `xl` there is no room
            beside the pitch, so the two sit side by side under it. */}
        <div className="hidden gap-4 lg:col-span-2 lg:grid lg:grid-cols-2 xl:col-span-1 xl:col-start-1 xl:row-start-1 xl:grid-cols-1">
          <FplDeadlineCard
            flagged={flagged}
            bank={squad.summary.bank}
            chips={
              squad.chips.length > 0 ? (
                <FplChipRail
                  chips={squad.chips}
                  activeChip={squad.activeChip}
                  gameweek={squad.gameweek.id}
                  variant="list"
                />
              ) : null
            }
          />
          <FplGameweekPanel squad={squad} variant="recap" />
        </div>
      </div>
        }
      />

      {/* The replacement list used to sit here. On a desktop the full list
          is now the workspace above; on a phone it is the drawer that
          `<FplReplacementsSection>` opens, mounted by the default export
          OUTSIDE this boundary — see the note down there. */}
    </>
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
 *
 *
 * THE PROVIDER AND THE REPLACEMENT SECTION SIT OUTSIDE THAT BOUNDARY, AND BOTH
 * HAVE TO.
 *
 * The selection is React state (see `FplSelectionProvider`), so it survives
 * exactly as long as the component holding it stays mounted. `Squad` re-runs
 * and re-suspends on any URL change — a gameweek step, a reach step — which
 * unmounts everything inside the boundary and remounts it. Put either of these
 * in there and clicking `+0.5` would silently clear the player you had
 * selected, then fetch nothing.
 *
 * Out here they persist across those navigations: the reach toggle changes
 * `?st=`, the section notices, and it refetches for the player still selected
 * while the old table stays on screen.
 *
 * The section is the PHONE's replacements drawer, and the compare layer beside
 * it is the phone's head-to-head; both portal over the page and render nothing
 * on a desktop (the workspace and the rail do that job there). Both render
 * nothing at all until something is selected, so the four non-pitch states
 * (no manager linked, not locked, unknown manager, unavailable) are
 * unaffected: nothing is selectable in any of them.
 *
 * ITS OWN `<Suspense fallback={null}>` is not for data — the section fetches
 * through an action, not a promise. It is because `useSearchParams` in a client
 * component must be inside a boundary or the route cannot be prerendered at
 * all. Null, because there is nothing to reserve space for until a click.
 *
 *
 * `FplDossierProvider` SITS OUT HERE FOR THE SAME REASON, AND IT IS NOT
 * OPTIONAL.
 *
 * It caches what we know about each (player, gameweek) pair. The panel that
 * reads it renders in the right-hand column, which is INSIDE the boundary
 * above — so a gameweek step unmounts that panel. With the cache out here the
 * remount is a render; with the cache inside it, every step backwards and
 * forwards would refetch a dossier we had already read.
 *
 * It deliberately does NOT read `useSearchParams`: the panel is handed
 * `squad.gameweek.id` from the server instead. That keeps the hook out of this
 * subtree, which matters because a component calling it must be inside a
 * Suspense boundary — and this provider has to be outside one.
 */
export default function FantasyTeamPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <FplSelectionProvider>
      <FplDossierProvider>
        {/* Outside the Suspense boundary for the same reason as the two
            above: the rail and the replacements section share one request
            per (player, gameweek), and a `?gw=`/`?st=` step must not throw
            the answers away. */}
        <FplAffordableCacheProvider>
          <div className="py-6 md:py-8">
            <Suspense fallback={<SquadSkeleton />}>
              <Squad searchParams={searchParams} />
            </Suspense>

            <Suspense fallback={null}>
              <FplReplacementsSection />
              {/* The phone's head-to-head layer, over the sheet or the
                  drawer. Out here for the same reason as the section: a
                  `?gw=` step must not unmount a layer the reader has open. */}
              <FplMobileCompare />
            </Suspense>
          </div>
        </FplAffordableCacheProvider>
      </FplDossierProvider>
    </FplSelectionProvider>
  );
}
