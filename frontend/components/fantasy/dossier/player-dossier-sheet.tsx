"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { OverlayPanel } from "@/components/ui/overlay-panel";
import { useIsDesktop } from "@/components/ui/use-media-query";
import type { FplPlayerDossier } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { FplPlayerPhoto } from "../fpl-player-photo";
import { useFplSelection } from "../replacements/selection-context";
import { DOSSIER_STATUS_COPY, useDossierEntry } from "./dossier-context";
import { FplDossierSection } from "./dossier-section";
import { FplDossierSignals } from "./dossier-signals";
import { FplDossierSlots } from "./dossier-slots";
import { FplDossierWhere } from "./dossier-where";
import { defaultMetricCell, dossierHeadline, dossierLayout } from "./metrics";
import { FplSeeReplacementsButton } from "./see-replacements-button";

/**
 * "About the player", on a phone: a bottom sheet over the squad.
 *
 * THE SAME DATA AS `player-dossier-panel.tsx`, DRAWN FOR A THUMB. Both are
 * pure readers of the same two contexts and both go through `useDossierEntry`,
 * so selecting a player costs exactly one action call however many surfaces
 * are watching — see that hook, and §0.5 of FPL_MOBILE_TEAM_FLOW_PLAN.md.
 *
 * WHY A SHEET AND NOT THE PANEL STACKED UNDER THE PITCH. The panel below the
 * pitch is what shipped before this pass, and on a 390px screen the pitch is
 * ~716px tall — so tapping a player scrolled nothing into view and the reader
 * had to hunt downward for the thing they had just asked for. A sheet arrives
 * where the thumb already is.
 *
 *
 * `open` IS A JS BRANCH, AND IT IS THE ONE PLACE IN THIS PASS THAT IS ALLOWED
 * TO BE.
 *
 * §0.4 of the plan says layout is decided in CSS and `matchMedia` only ever
 * decides behaviour. A portal is the case that rule cannot cover: this content
 * is rendered into `document.body`, so `lg:hidden` on any ancestor does
 * nothing to it. The panel would still be on screen at 1400px.
 *
 * It costs nothing here, which is why it is safe. `useIsDesktop()` is `null`
 * until after hydration, so `open` is false on the server and on the first
 * client render — and a sheet is only ever opened by a TAP, which cannot
 * happen before hydration. There is no frame in which the wrong thing is
 * visible, because nothing is visible until someone asks.
 *
 * The same branch is what closes the sheet on a rotate past `lg`: `isDesktop`
 * flips true, `open` goes false, and the desktop panel picks the selection up
 * from the same context without a beat.
 *
 *
 * DISMISSING CLEARS THE SELECTION, DELIBERATELY. `close` toggles the selected
 * player off rather than hiding a sheet that is still "about" someone. Two
 * reasons: the pitch's ring and dim read the same `selectedElementId`, so a
 * sheet-only close would leave a player ringed with nothing open and no way to
 * tell why; and `replacementsRequested` hangs off the selection, so a stale
 * selection is a stale replacement table waiting to be re-opened. One act, one
 * piece of state. (§11.2 of the plan records the alternative — keeping him
 * pinned — and what it would need.)
 */

/** Half the screen, as the screenshots draw it. `dvh`, never `vh` — §0.6. */
const HEIGHT_HALF = "60dvh";
/** What a drag up, a tap on the grabber, or a scroll gets you. */
const HEIGHT_FULL = "92dvh";
/** Scrolled further than this and the sheet takes the taller height. */
const EXPAND_AT = 8;

export function FplPlayerDossierSheet({ gameweek }: { gameweek: number }) {
  const { selectedElementId, toggle } = useFplSelection();
  const isDesktop = useIsDesktop();
  const entry = useDossierEntry(selectedElementId, gameweek);

  const [expanded, setExpanded] = useState(false);

  // A NEW PLAYER OPENS AT HALF HEIGHT. Carrying the previous player's expanded
  // state over means tapping a second card throws a full-height sheet up over
  // the pitch, which is not what the tap asked for. React's "adjust state when
  // a prop changes" pattern, during render — the same shape `OverlayPanel`
  // uses, and for the same reason `react-hooks/set-state-in-effect` exists.
  const [prevSelected, setPrevSelected] = useState(selectedElementId);
  if (prevSelected !== selectedElementId) {
    setPrevSelected(selectedElementId);
    // ONLY WHEN A PLAYER IS ARRIVING, NEVER WHEN ONE IS LEAVING.
    //
    // Dismissing clears the selection, so an unconditional reset fired on the
    // way out too — and the sheet's height is animated now, so it collapsed
    // 92dvh → 60dvh WHILE it was sliding off screen. The top edge raced the
    // slide and the close read as a crumple rather than an exit. Leaving the
    // height alone lets it leave at whatever size it was.
    //
    // The next selection still opens at half height: `null` → an id is a
    // change too, so this fires on the way back in.
    if (selectedElementId !== null) setExpanded(false);
  }

  const close = useCallback(() => {
    if (selectedElementId !== null) toggle(selectedElementId);
  }, [selectedElementId, toggle]);

  const open = selectedElementId !== null && isDesktop === false;

  const dossier = entry?.status === "ok" ? entry.dossier : null;
  const name = dossier
    ? (dossier.row.player_name ?? dossier.row.web_name)
    : null;

  return (
    <OverlayPanel
      open={open}
      onClose={close}
      side="bottom"
      height={expanded ? HEIGHT_FULL : HEIGHT_HALF}
      // Named for whoever is in it the moment it is announced. "Player stats"
      // covers the frame before the row lands; "Dialog" would cover nothing.
      label={name ? `About ${name}` : "Player stats"}
    >
      <Grabber expanded={expanded} onToggle={() => setExpanded((v) => !v)} />

      <div
        // THE SCROLL IS WHAT EXPANDS IT, and that is the whole gesture design:
        // nobody has to discover that the grabber is draggable, because the
        // first flick upward through the content does the same thing. iOS
        // sheets behave this way and thumbs already know it.
        //
        // `overscroll-contain` stops a flick at the end of this list from
        // chaining into the page behind — which is locked anyway, but on iOS
        // an unlocked chain is what produces the rubber-band that makes a
        // sheet feel detached from the app.
        onScroll={(e) => {
          if (!expanded && e.currentTarget.scrollTop > EXPAND_AT) {
            setExpanded(true);
          }
        }}
        className="flex-1 overflow-y-auto overscroll-contain"
      >
        {entry === null || entry.status === "loading" ? (
          <SheetSkeleton />
        ) : entry.status === "ok" ? (
          <SheetBody dossier={entry.dossier} />
        ) : entry.status === "none" ? (
          // Not one of the fifteen, or no manager linked. Unreachable from the
          // pitch — every card on it is one of the fifteen — so this says
          // nothing rather than inventing an explanation for a state the
          // reader cannot have caused.
          null
        ) : (
          <p className="px-4 py-5 text-[13.5px] leading-relaxed text-text-primary/55">
            {DOSSIER_STATUS_COPY[entry.status]}
          </p>
        )}
      </div>

      {/* The footer is a SIBLING of the scroll area, not the last thing inside
          it, which is what pins it to the sheet's bottom edge without
          `position: sticky` and without it ever overlapping the last row. The
          panel is `flex flex-col`; the list above is `flex-1`. */}
      {dossier && <SheetFooter dossier={dossier} />}
    </OverlayPanel>
  );
}

/**
 * The handle, and the only visible control for the sheet's two heights.
 *
 * A REAL BUTTON. The bar is the thing every reader reaches for, so it has to
 * be reachable by keyboard and announce what it does — a decorative `<div>`
 * with a drag listener leaves the taller height unreachable for anyone not
 * using a thumb. 44px of tap area around a 4px bar, per the house rule.
 */
function Grabber({
  expanded,
  onToggle,
}: {
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-label={expanded ? "Collapse to half screen" : "Expand to full screen"}
      className="flex min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span
        aria-hidden="true"
        className="h-1 w-9 rounded-full bg-accent/40"
      />
    </button>
  );
}

/** Everything we hold about him, in the order a phone should read it. */
function SheetBody({ dossier }: { dossier: FplPlayerDossier }) {
  const { row } = dossier;
  const { spine, block } = dossierLayout(row.position_short);

  return (
    <>
      <Hero dossier={dossier} />

      <FplDossierSignals dossier={dossier} />

      {/* ── The trio ──
          The three figures from the screenshots, and the only place on this
          sheet where a number is bigger than its neighbours. They come from
          the registry (`sheetHeadline`), so they are the same numbers the
          spine states further down rather than a second calculation of them.

          THREE ACROSS AT EVERY WIDTH. This sheet is never wider than a phone,
          so there is no ladder to climb — the container queries that make the
          desktop panel go two, three and five across are doing nothing in
          here, and that is correct rather than wasteful. */}
      <dl className="grid grid-cols-3 divide-x divide-text-primary/[0.06] border-y border-text-primary/[0.06]">
        {dossierHeadline().map((metric) => (
          <div key={metric.key} className="px-3 py-3 text-center" title={metric.title}>
            <dt className="font-mono text-[10.5px] font-bold uppercase tracking-[1px] text-text-primary/35">
              {metric.label}
            </dt>
            <dd className="mt-1.5 font-mono text-[19px] font-bold leading-none tabular-nums text-text-primary/90">
              {metric.render
                ? metric.render(dossier)
                : defaultMetricCell(metric, dossier)}
            </dd>
          </div>
        ))}
      </dl>

      {/* ── The spine, one section per row ──
          ONE COLUMN IS THE RIGHT ANSWER HERE, not a fallback — the same point
          `player-dossier-panel.tsx` makes about a 390px handset, except that
          here it is true at every width the sheet can ever have. The sections
          are rendered by the same component the desktop panel uses, so a
          metric added to the registry appears on both without anyone
          remembering to add it twice. */}
      {spine.map((section) => (
        <FplDossierSection
          key={section.key}
          section={section}
          dossier={dossier}
        />
      ))}

      <FplDossierWhere zone={null} playerName={row.web_name} />

      {block && (
        <FplDossierSlots
          section={block}
          dossier={dossier}
          position={row.position_short}
        />
      )}
    </>
  );
}

/**
 * Who he is, at the top of the sheet.
 *
 * TALLER AND LOUDER THAN THE PANEL'S HEADER, on purpose. The panel's header
 * sits inside a column that already says whose team this is; the sheet arrives
 * over a pitch of fifteen faces and has to answer "which one did I just tap"
 * before anything else. A `size-16` photo and the name over two lines is what
 * the screenshots draw, and it is about 40px more than the panel spends.
 *
 * THE CLUB WASH IS DOUBLE THE PANEL'S. `14` alpha trims a header; `28` carries
 * one. `lightenIfVisible` first, because four clubs ship `#FFFFFF` as their
 * brand hex and it is invisible on this background — the same call every other
 * club-coloured surface in this area makes.
 */
function Hero({ dossier }: { dossier: FplPlayerDossier }) {
  const { row, player } = dossier;
  const full = row.player_name ?? row.web_name;

  // "Morgan Rogers" → "Morgan" light, "Rogers" heavy, as the screenshot draws
  // it. A single-token name (a mononym, or a `web_name` fallback) keeps the
  // heavy weight and renders nothing above it rather than an empty line.
  const cut = full.lastIndexOf(" ");
  const given = cut > 0 ? full.slice(0, cut) : null;
  const family = cut > 0 ? full.slice(cut + 1) : full;

  const colour = row.team_colour ? lightenIfVisible(row.team_colour) : null;

  return (
    <header
      className="flex items-center gap-4 px-4 pb-4 pt-1"
      style={
        colour
          ? { background: `linear-gradient(180deg, ${colour}28, transparent)` }
          : undefined
      }
    >
      <span className="relative size-16 shrink-0 overflow-hidden rounded-full bg-text-primary/[0.05] text-[18px]">
        <FplPlayerPhoto
          fplCode={row.fpl_code}
          ourPhotoUrl={row.photo_url}
          positionShort={row.position_short}
        />
      </span>

      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/45">
          {row.position_short}
          {player.isCaptain && " · C"}
          {player.isViceCaptain && " · V"}
        </p>
        {given && (
          <p className="mt-1 truncate text-[17px] font-medium leading-tight text-text-primary/70">
            {given}
          </p>
        )}
        <h2 className="truncate text-[24px] font-black leading-tight tracking-tight text-text-primary">
          {family}
        </h2>
        <p className="mt-0.5 truncate text-[13px] text-text-primary/50">
          {row.club_short} · £{row.price.toFixed(1)}m
        </p>
      </div>
    </header>
  );
}

/**
 * The two things to do next, pinned to the bottom edge.
 *
 * THE PRIMARY IS THE SAME BUTTON THE DESKTOP PANEL USES. It already owns
 * `aria-controls="replacements"`, the requested/not-requested copy and the
 * gate that keeps the expensive half of this feature behind an explicit act —
 * forking it for the sheet would fork all three. `variant="sheet"` changes the
 * padding and drops the panel's top border, nothing else.
 *
 * THE PROFILE LINK IS SECONDARY AND IS NOT A BUTTON-LOOKING THING. On this
 * page a tap on a card selects rather than navigates (§0.2 of
 * FPL_REPLACEMENT_SUGGESTIONS_PLAN.md), so his full profile needs a deliberate
 * route out — but it leaves the flow entirely, and dressing it like the
 * primary would invite taps from people who meant to compare.
 */
function SheetFooter({ dossier }: { dossier: FplPlayerDossier }) {
  const { row } = dossier;

  return (
    <div className="shrink-0 border-t border-text-primary/[0.08] bg-bg-card px-4 pb-3 pt-3">
      <FplSeeReplacementsButton playerName={row.web_name} variant="sheet" />

      {row.slug && (
        <Link
          href={`/player/${row.slug}`}
          className="mt-2 flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 font-mono text-[12px] font-bold uppercase tracking-[1px] text-text-primary/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Full profile <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}

/**
 * Reserves the sheet's shape while the row is in flight.
 *
 * A SECOND SKELETON RATHER THAN THE PANEL'S, and this is the one place in this
 * pass where duplication is right. A skeleton's only job is to be the shape of
 * the thing that replaces it, and the two things are different shapes — the
 * panel's is a five-across grid ladder, this is a hero, a trio and a stack.
 * Sharing one would mean neither matched.
 */
function SheetSkeleton() {
  return (
    <div
      aria-busy="true"
      className="animate-pulse motion-reduce:animate-none"
    >
      <div className="flex items-center gap-4 px-4 pb-4 pt-1">
        <div className="size-16 shrink-0 rounded-full bg-text-primary/[0.05]" />
        <div className="min-w-0 flex-1">
          <div className="h-[10px] w-[18%] rounded bg-text-primary/[0.04]" />
          <div className="mt-2 h-[14px] w-[38%] rounded bg-text-primary/[0.04]" />
          <div className="mt-2 h-[20px] w-[55%] rounded bg-text-primary/[0.05]" />
        </div>
      </div>

      <div className="grid grid-cols-3 divide-x divide-text-primary/[0.06] border-y border-text-primary/[0.06]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="px-3 py-3">
            <div className="mx-auto h-[10px] w-[60%] rounded bg-text-primary/[0.04]" />
            <div className="mx-auto mt-2 h-[18px] w-[45%] rounded bg-text-primary/[0.05]" />
          </div>
        ))}
      </div>

      {[0, 1, 2].map((i) => (
        <div key={i} className="border-t border-text-primary/[0.06] px-4 py-3">
          <div className="h-[11px] w-[32%] rounded bg-text-primary/[0.05]" />
          <div className="mt-3 h-[76px] rounded bg-text-primary/[0.02]" />
        </div>
      ))}
    </div>
  );
}
