import type { Metadata } from "next";
import { Suspense } from "react";
import { FplChipRail } from "@/components/fantasy/fpl-chip-rail";
import { FplDeadline } from "@/components/fantasy/fpl-deadline";
import { FplDeadlineStrip } from "@/components/fantasy/fpl-deadline-strip";
import { FplPitchLegend } from "@/components/fantasy/fpl-pitch-legend";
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
 * `/api/fantasy/player-replace` route. `gw` and `st` stay because they describe the
 * VIEW rather than the viewer and should survive a share.
 */
interface SearchParams {
  gw?: string;
  st?: string;
}

/**
 * The pitch's own width, as a CSS expression — used TWICE, and that is the
 * point.
 *
 * `(100dvh - 14rem) * 0.545` is the aspect ratio worked backwards: 0.545 is
 * W/H of the pitch box, so this is the width at which the whole thing — grass
 * plus bench band — fits the viewport without scrolling.
 *
 * 550px IS THE FLOOR AND IT IS ABOUT CARD SIZE. A five-man row fits five cards
 * at ~17.8% of the pitch each (see `rowGeometry`), and the name on each is
 * `clamp(7px, 1.9cqw, 12.5px)` sized off the PITCH — so pitch width is what
 * decides whether that card is 78px or 98px, and whether the name under the
 * photo is readable or a smudge. Below 550 a 3-5-2 stops being legible.
 *
 * ABOVE THE FLOOR IT GROWS WITH THE SCREEN, via the same height-fitted term as
 * before: `(100dvh - 14rem) * 0.545` is the width whose derived HEIGHT fills
 * what is left under the header, so growing through it never costs more
 * scrolling than the pitch already needs. It only exceeds the floor above
 * ~1230px of viewport height, so on a laptop the pitch is 550px and ~1009px
 * tall — taller than the fold, and scrolling to the bench is the accepted
 * price of legible cards. On a tall monitor it opens up on its own.
 *
 * 720px CAPS IT, and that cap protects the DOSSIER rather than the pitch: this
 * column is subtracted from the page before the panel beside it gets anything,
 * and past ~720 the panel starts losing the container-query breakpoints that
 * keep it short. 0.545 is 400/734 and must track the pitch's aspect ratio.
 *
 * THE GRID TRACK USES THE SAME EXPRESSION, so the column is exactly as wide as
 * the pitch inside it and the dossier absorbs everything else. Giving the
 * pitch a fraction of the page instead — it had two fifths — hands it a track
 * it cannot fill, because its width is decided by HEIGHT: on a 1080p screen
 * the pitch wants ~440px and was sitting centred in a ~685px track with 120px
 * of dead space either side, which is exactly the gap visible beside it in the
 * screenshot. If you change this, change it in one place; the two must agree
 * or the dead space comes back.
 *
 * THE SPACES AROUND THE MINUS ARE MANDATORY AND ARE NOT A STYLE CHOICE. CSS
 * `calc()` requires whitespace around `+` and `-`; `calc((100dvh-14rem)*...)`
 * is invalid and the browser drops it. That exact string appears in Tailwind
 * arbitrary values all over this repo and works there ONLY because Tailwind
 * parses and re-emits the arithmetic itself — `calc((100dvh-13rem)*2/3)` ships
 * as `66.6667dvh - 8.66667rem`. This is a plain inline style, so nothing
 * normalises it and it has to be written correctly by hand.
 *
 * When it was written the compact way, `var(--fpl-pitch-w)` resolved to
 * nonsense, which made `grid-template-columns` invalid at computed-value time.
 * That does NOT fall back to the `grid-cols-1` rule underneath — it falls back
 * to the property's initial value, `none` — so the whole page silently
 * collapsed into one implicit column with the pitch full width and the panels
 * stacked below it.
 */
const PITCH_W = "min(720px, max(550px, calc((100dvh - 14rem) * 0.545)))";

/**
 * Below `lg` the tracks stack and the pitch is capped and centred like any
 * other block. From `lg` up its track is already exactly `PITCH_W`, so the cap
 * is removed and it simply fills — `mx-0` because centring inside a track that
 * fits it precisely is a no-op that only confuses the next reader.
 */
const PITCH_WIDTH = "mx-auto w-full max-w-[560px] lg:mx-0 lg:max-w-none";

/**
 * The side column FILLS its track. There is no cap any more.
 *
 * IT WAS CAPPED AT 560 FOR A GOOD REASON THAT NO LONGER HOLDS. Every row in
 * every panel used to be a label hard left and a number hard right, and at
 * 900px wide "Your score" and "78" are most of a foot apart with nothing
 * pairing them. So the column was capped and centred, which is what left the
 * gap between the dossier's right edge and the manager bar's.
 *
 * Both panels are grids now, and every grid in them is driven by a CONTAINER
 * query rather than the viewport — so width buys COLUMNS, not leader lines.
 * The dossier goes two, three, then five across; the gameweek panel goes two
 * then three. Wider is now strictly shorter, which is the whole reason to fill
 * the track.
 *
 * If a panel is ever added here that is still a plain list of label/number
 * rows, it needs the same treatment before it goes in — not a cap put back on
 * this column, which would re-introduce the dead space for everyone.
 */
const PANEL_WIDTH = "w-full min-w-0";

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
      <FplManagerBar squad={squad} />

      {/* Directly under the numbers: the deadline is the one fact that decides
          whether anything else on the page is still actionable. */}
      <FplDeadlineStrip
        nextDeadline={squad.nextDeadline}
        bank={squad.summary.bank}
        activeChipLabel={activeChipLabel}
        chipsAvailable={chipsAvailable}
        flagged={flagged}
      />

      {/* THE CHIP RAIL IS PART OF THE HEADER ON A PHONE AND A FOOTER ON A
          DESKTOP, so it is rendered in both places with complementary
          visibility and never moved.

          WHY IT MOVES AT ALL. Below `lg` the grid's tracks stack, which puts
          the rail roughly 800px of scrolling below the numbers it belongs
          with — a wildcard is a fact about this gameweek, and FPL's own mobile
          screen puts chips in the header block for that reason.

          WHY TWO INSTANCES RATHER THAN ONE MOVED BY `order-*`. Ordering only
          works between siblings of one flex or grid container, and these two
          positions are on opposite sides of the pitch grid — the rail would
          have to become a child of that grid and then span it, which is a
          layout change to the pitch to reposition a row of eight small tiles.
          The rail is cheap markup and no extra request; the hidden copy is
          `display:none`, so it is out of the accessibility tree too and there
          is no duplicate "Chips" landmark. */}
      <div className="mt-4 lg:hidden">
        <FplChipRail chips={squad.chips} activeChip={squad.activeChip} gameweek={squad.gameweek.id} />
      </div>

      {/* TWO FIFTHS TO THE SQUAD, THREE TO EVERYTHING ABOUT THE GAMEWEEK.
          It was an even split, which spent half the page on a pitch that is
          capped by viewport HEIGHT anyway — on a 1080p screen the pitch wants
          ~466px and was being handed a ~690px track to sit centred in, while
          the dossier beside it was squeezed to the same 560px cap.

          THE PITCH TRACK IS THE PITCH'S OWN WIDTH, NOT A FRACTION OF THE PAGE.
          A fraction is the obvious thing and is wrong here, because the pitch
          is sized by viewport HEIGHT — hand it two fifths of a 1920 screen and
          it takes ~440 of the ~685 it was given and sits centred in the rest.
          `PITCH_W` is the same expression the pitch itself uses, so the track
          fits it exactly and every remaining pixel goes to the dossier.

          `minmax(0, 1fr)` on the right, and the `0` is load-bearing — a bare
          `1fr` floors at min-content, so one unbroken news string in a panel
          would push its track wider and shove the pitch over.

          Below `lg` the tracks stack, pitch first — the reading order the page
          wants anyway, which is why no `order-*` classes are needed. The whole
          expression is scoped to `lg` so its 440px floor can never overflow a
          phone. */}
      <div
        className="mt-4 grid grid-cols-1 items-start gap-4 md:mt-6 lg:grid-cols-[var(--fpl-pitch-w)_minmax(0,1fr)] lg:gap-6"
        // Through a custom property rather than inlined into the arbitrary
        // class: the expression carries commas and nested functions, and
        // Tailwind's bracket syntax would need every space escaped. This also
        // keeps `PITCH_W` the single definition, shared with the pitch itself.
        style={{ ["--fpl-pitch-w" as string]: PITCH_W }}
      >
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
          {/* Directly under the fifteen cards whose fixture strips it
              explains. Centred to match the formation line above it. */}
          <div className="mt-3 flex justify-center">
            <FplPitchLegend />
          </div>
        </div>

        {/* THE COLUMN'S ORDER CHANGES ON A CLICK, which is why a client
            component owns it rather than this server one.

            Nothing selected  →  gameweek (full)     ·  transfers (full)
            A player selected →  dossier  ·  gameweek (compact)  ·  transfers (compact)

            ALL FOUR VARIANTS ARE RENDERED HERE, on the server, and handed over
            as props — so the squad never crosses into the client bundle and
            `FplDossierColumn` only decides which pair to show. The reasoning,
            and why this beats passing `variant` down, is on that component.
            Rendering the unused half and discarding it is a little extra
            markup and no extra request. */}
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
            transfersFull={<FplTransfersPanel squad={squad} />}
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
      </div>

      {/* The desktop position — unchanged, and the only one at `lg`. See the
          note on the mobile instance above the pitch. */}
      <div className="mt-4 hidden md:mt-6 lg:block">
        <FplChipRail chips={squad.chips} activeChip={squad.activeChip} gameweek={squad.gameweek.id} />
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
      {/* The deadline strip's slot, so the pitch does not drop when it lands. */}
      <div className="mt-3 h-[66px] rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015]" />
      {/* Tracks must match the real grid above, or the pitch jumps sideways
          the moment the squad resolves. */}
      <div
        className="mt-4 grid grid-cols-1 items-start gap-4 md:mt-6 lg:grid-cols-[var(--fpl-pitch-w)_minmax(0,1fr)] lg:gap-6"
        style={{ ["--fpl-pitch-w" as string]: PITCH_W }}
      >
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
