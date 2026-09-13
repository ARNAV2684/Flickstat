import type { ReactNode } from "react";

/**
 * The squad view runs wider than the rest of the site.
 *
 * Every other page applies the house container itself —
 * `max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8`, as in
 * `app/leagues/[competition]/home-content.tsx`. `<main>` in the root layout
 * sets no width of its own, so a page opts IN. This one opts in to something
 * different rather than opting out of everything: there is no layout surgery
 * here and nothing else on the site is affected.
 *
 * WHY WIDER. A pitch is a fixed 400:600 portrait, and beside it sit a KPI strip
 * and a chip rail that are naturally horizontal. Squeezed into the 1152px
 * `xl:max-w-6xl` container the pitch either shrinks until the player cards
 * cannot hold a name and three fixtures, or it eats the full column and pushes
 * everything else below the fold. Widening buys the room to put the squad and
 * its context side by side.
 *
 * WHY NOT EDGE TO EDGE. `max-w-[1800px]` because "full width" stops being a
 * feature on a 34" ultrawide — a 3440px pitch is a novelty, and the eye cannot
 * take in a KPI strip that long. The horizontal padding stays for the same
 * reason it exists everywhere else: content flush against the viewport reads as
 * broken rather than as immersive.
 *
 * BELOW `lg` THIS IS A DIFFERENT PAGE, NOT A NARROWER ONE. It used to say the
 * mobile treatment was deferred and that the narrow render was "merely untuned
 * rather than broken". That was true until 2026-09-13 and is not any more —
 * see FPL_MOBILE_TEAM_FLOW_PLAN.md, which is the pass that landed.
 *
 * What the container does here is unchanged and still right: fall back to the
 * standard house widths, because 1800px on a 390px screen is not a layout.
 * What changed is everything inside it. Below `lg` the page is a SUMMARY
 * HEADER (the manager bar as one scrolling row of six, then the chip rail),
 * then NOTHING BUT THE SQUAD, then the gameweek and transfers panels folded
 * into one collapsed disclosure. That much is built.
 *
 * STILL TO COME, AND NOT YET TRUE OF THIS ROUTE: selecting a player will open
 * a bottom sheet (Phase 3) whose primary action slides in a drawer of
 * replacements (Phase 5). Until those land, a tap below `lg` opens the dossier
 * panel stacked under the pitch, exactly as it did before this pass — see the
 * note in `dossier-column.tsx` for why that is held back a phase rather than
 * hidden now. Neither overlay will live in this subtree when it arrives; both
 * portal to `document.body` via `components/ui/overlay-panel.tsx`.
 *
 * `lg` IS THE ONLY SEAM, and it is the same 1024px the pitch grid switches on.
 * If you are adding a breakpoint to this route, check first whether the thing
 * you are reaching for is really a third layout or just this one, unfinished.
 *
 * `pb-*` clears the fixed bottom nav, which the root layout only pads for on
 * `<main>` — that padding still applies, so nothing extra is needed here.
 */
export default function FantasyTeamLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 md:max-w-3xl md:px-8 lg:max-w-[1800px]">
      {children}
    </div>
  );
}
