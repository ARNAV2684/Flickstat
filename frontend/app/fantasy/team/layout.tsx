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
 * DESKTOP FIRST, AND THAT IS A CHOICE, NOT AN OVERSIGHT. The mobile treatment
 * is deliberately deferred (see FPL_TEAM_PAGE_PLAN.md). Below `lg` this falls
 * back to the standard container so the route is merely UNTUNED on a phone
 * rather than broken — a 1800px-wide grid on a 375px screen would be. Do not
 * read the narrow behaviour as the finished mobile design.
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
