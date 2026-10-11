import { HubBand, HubCrest, HubGlow } from "@/components/home/hub-backdrop";
import { LeagueSwitcher } from "@/components/home/league-switcher";

/**
 * The top of a league hub: the league switcher, the wordmark, and the themed
 * glow and crest behind them.
 *
 * Shared by the page (app/leagues/[competition]/home-content.tsx) and the
 * route's loading screen (./loading.tsx), so a switch that has to wait for the
 * server shows the same hero -- same height, same colours -- instead of
 * flashing to an unthemed wordmark and back. A server component composing the
 * client pieces; it holds no state of its own.
 *
 * One `isolate` band (HubBand) so the glow's -z-10 stays scoped to it rather
 * than escaping to whichever ancestor forms a stacking context. The glow spans
 * the switcher AND the hero -- it is the light falling from under the navbar --
 * so it lives at the band level, not inside the hero. Both ambient layers
 * crossfade per league (hub-backdrop.tsx); neither touches the wordmark or the
 * tagline, because league colour stays chrome, never content
 * (frontend/CLAUDE.md).
 */
export function HubHero({
  themed,
  preview = false,
  facts,
}: {
  /** False for a competition the switcher doesn't offer (no crest artwork,
   *  e.g. Champions League): no glow, no crest, as it always has been. */
  themed: boolean;
  /** The loading screen's copy -- see LeagueSwitcher's `preview`. */
  preview?: boolean;
  /** The rotating facts line under the tagline. The page passes its gated,
   *  Suspense-wrapped facts; the loading screen has none to show. */
  facts?: React.ReactNode;
}) {
  return (
    <HubBand className="mb-5 md:mb-8">
      {themed && <HubGlow className="h-50 md:h-72" />}

      {/* Desktop only — phones get the floating league pill
          (components/layout/mobile-league-pill.tsx, from the root layout).
          Docks into the header chip as it scrolls under the navbar. */}
      <LeagueSwitcher preview={preview} />

      {/* `min-h-50` + the flex centering matters: this div's natural height is
          just the wordmark + tagline (~60px), so without a floor the crest —
          anchored from its own top edge, not centred — had nowhere to render
          before `overflow-hidden` chopped it down to a sliver. The floor has to
          match (or exceed) the crest's own top offset + height, or
          overflow-hidden hard-clips it. `isolate` keeps the crest's -z-10
          behind the wordmark but above the glow. */}
      <div className="relative isolate overflow-hidden min-h-50 flex flex-col items-center justify-center text-center">
        {themed && <HubCrest />}
        <h1 className="text-[22px] md:text-[28px] font-black tracking-tight mb-0.5">
          <span className="text-orange-500">flick</span>
          <span className="text-text-primary/90">stat</span>
        </h1>
        <p className="text-[12px] md:text-[13px] text-text-primary/30 font-medium">
          Stats that hit different.
        </p>
        {facts}
      </div>
    </HubBand>
  );
}
