import type { Metadata } from "next";
import { Suspense } from "react";
import { FplChipRail } from "@/components/fantasy/fpl-chip-rail";
import { FplDeadline } from "@/components/fantasy/fpl-deadline";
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
import { FplTransfersPanel } from "@/components/fantasy/fpl-transfers-panel";
import { FplReplacementsSection } from "@/components/fantasy/replacements/replacements-section";
import { FplSelectionProvider } from "@/components/fantasy/replacements/selection-context";
import { getProfile } from "@/lib/auth/dal";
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
 * THE PITCH IS CAPPED BY HEIGHT, NOT WIDTH. It is a 400:734 portrait now that
 * the bench band is part of it, so width is what makes it tall: a flat 620px
 * cap rendered it over a thousand pixels tall and pushed everything below it
 * off the fold. `(100dvh − 14rem) × 0.545` is the width whose derived height
 * fits what is left after the header, the summary bar and the gaps; the 560px
 * cap stops it growing absurd on a tall monitor and the 420px floor stops the
 * cards becoming illegible on a short one. The 0.545 is 400/734 and MUST be
 * updated if the pitch's aspect ratio changes.
 *
 * Widening the page does not mean a bigger pitch — the room goes to the half
 * beside it, which holds the gameweek numbers and the transfers. That is the
 * argument for the wider container in layout.tsx.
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

/**
 * The route's URL contract. `gw` gameweek, `st` reach step — and nothing else.
 *
 * `sel` USED TO BE HERE AND WAS REMOVED ON PURPOSE. It named the selected
 * player, which meant the selection travelled in every link anyone shared: two
 * managers can own the same player, so a URL copied from one team opened on the
 * other with a player already ringed and a replacement table already open —
 * a choice that manager never made. The selection is React state now, in
 * `FplSelectionProvider`, and reaches the server through the
 * `loadFplReplacements` action. `gw` and `st` stay because they describe the
 * VIEW rather than the viewer and should survive a share.
 */
interface SearchParams {
  gw?: string;
  st?: string;
}

const PITCH_WIDTH =
  "mx-auto w-full max-w-[560px] lg:max-w-[min(560px,max(420px,calc((100dvh-14rem)*0.545)))]";

/**
 * The side column is capped and centred in its half rather than filling it.
 *
 * The container runs to 1800px (see layout.tsx), so half of it is ~885px — and
 * every row in both panels is a label hard left with a number hard right. At
 * that width "Your score" and "78" are most of a foot apart and the eye has to
 * travel to pair them, which is the opposite of legible. 560px matches the
 * pitch's own cap, so the two halves read as a matched pair.
 */
const PANEL_WIDTH = "mx-auto w-full max-w-[560px]";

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

  return (
    <>
      <FplManagerBar squad={squad} />

      {/* TWO EQUAL HALVES: the squad on the left, everything about the gameweek
          on the right. `minmax(0,1fr)` twice rather than `grid-cols-2` — a bare
          `1fr` floors at min-content, so a long player name or an unbroken news
          string in a panel would push its track past half and shove the pitch
          over. The two caps above keep each half's content to 560px, centred,
          so the halves stay visually matched on a 1800px container.

          Below `lg` the tracks stack, pitch first — the reading order the page
          wants anyway, which is why no `order-*` classes are needed. */}
      <div className="mt-4 grid grid-cols-1 items-start gap-4 md:mt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
        <div className={PITCH_WIDTH}>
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

        {/* THE COLUMN'S ORDER CHANGES ON A CLICK, which is why a client
            component owns it rather than this server one.

            Nothing selected  →  gameweek (full)  ·  transfers
            A player selected →  dossier  ·  gameweek (compact)  ·  transfers

            Both gameweek variants are rendered HERE, on the server, and handed
            over as props — so the squad never crosses into the client bundle
            and `FplDossierColumn` only decides which one to show. The
            reasoning, and why this beats passing `variant` down, is on that
            component. */}
        <div className={PANEL_WIDTH}>
          <FplDossierColumn
            // The RESOLVED gameweek, not the raw `?gw=`: the dossier has to
            // describe the same week as the pitch, including when the URL asks
            // for one that does not exist.
            gameweek={squad.gameweek.id}
            gameweekFull={<FplGameweekPanel squad={squad} />}
            gameweekCompact={<FplGameweekPanel squad={squad} variant="compact" />}
            // Directly under the gameweek numbers, because a transfer hit is
            // one of them — it comes straight off the score in the panel above.
            transfers={<FplTransfersPanel squad={squad} />}
          />

          {/* All fifteen, not just the eleven — a flagged substitute is exactly
              the one you need to know about before the deadline.
              PERMANENTLY COMMENTED OUT (§7.4 of FPL_PLAYER_DOSSIER_PLAN.md).
              The flag list it existed for now lives in the dossier's signals
              strip, which is the only place FPL's `news` string is readable. */}
          {/* <FplSquadNotes players={allPlayers} /> */}
        </div>
      </div>

      <div className="mt-4 md:mt-6">
        <FplChipRail chips={squad.chips} activeChip={squad.activeChip} />
      </div>

      {/* The replacement table used to sit here, in a nested Suspense boundary
          reading `?sel=`. It is now `<FplReplacementsSection>`, mounted by the
          default export OUTSIDE this boundary — see the note down there. */}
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
      <div className="mt-4 grid grid-cols-1 items-start gap-4 md:mt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
        <div className={PITCH_WIDTH}>
          <div
            className="rounded-[14px] border border-text-primary/[0.04] bg-text-primary/[0.015]"
            style={{ aspectRatio: "400 / 734" }}
          />
        </div>
        <div className={`hidden lg:block ${PANEL_WIDTH}`}>
          <div className="h-[220px] rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015]" />
        </div>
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
 * The section renders after the boundary, which is where the table has always
 * appeared — at the end of the squad's own output, under the chip rail. It
 * renders nothing at all until something is selected, so the four non-pitch
 * states (no manager linked, not locked, unknown manager, unavailable) are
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
        <div className="py-6 md:py-8">
          <Suspense fallback={<SquadFallback />}>
            <Squad searchParams={searchParams} />
          </Suspense>

          <Suspense fallback={null}>
            <FplReplacementsSection />
          </Suspense>
        </div>
      </FplDossierProvider>
    </FplSelectionProvider>
  );
}
