import type { Metadata } from "next";
import BeamsBackground from "@/components/kokonutui/beams-background";
import { TextFlippingBoard } from "@/components/ui/text-flipping-board";
import { RippleButton } from "@/components/ui/ripple-button";

export const metadata: Metadata = {
  title: "FPL Team Analysis | FlickStat",
  description:
    "Let FlickStat find the moves your Fantasy Premier League team is missing — the transfers, captaincy and differentials your mini-league won't see coming.",
  openGraph: {
    title: "Your Mini-League Won't See This Coming | FlickStat",
    description:
      "Let FlickStat find the moves your Fantasy Premier League team is missing.",
  },
};

/**
 * Premier League brand colours for the beams, split by theme.
 *
 * Same values as the --color-epl-* tokens in app/globals.css; they're repeated
 * as literals because the beams are painted into a <canvas>, which can't read
 * CSS custom properties. If those tokens ever change, change these too.
 *
 * The split is not decoration. Neon mint (#00ff85) at ~20% alpha over the
 * light background (#FAF8F5) is barely a smudge, and Valentino purple
 * (#38003c) over the dark one (#1A1819) is a dark patch on a dark patch — so
 * each theme gets the members of the palette that actually register on it.
 */
const EPL_BEAMS_LIGHT = ["#38003c", "#e90052", "#963cff", "#360d3a"];
const EPL_BEAMS_DARK = ["#963cff", "#e90052", "#00ff85", "#963cff", "#e90052"];

/**
 * Split-flap boards are fixed grids (22 cols x 6 rows) and the component
 * word-wraps to fit. This lands as two centred lines — "YOUR MINI-LEAGUE
 * WON'T" is exactly 22 characters, so it fills a row edge to edge.
 *
 * Straight apostrophe, deliberately: the flap alphabet has ' but not the
 * typographic ’, and any character outside the alphabet flips to a blank.
 */
const HEADLINE = "Your Mini-League Won't See This Coming.";

export default function FplPage() {
  return (
    // .league-premier-league resolves the --league-* tokens below (and the
    // derived wash/hairline) to the PL palette — see app/globals.css.
    <div className="league-premier-league">
      <BeamsBackground
        colors={EPL_BEAMS_LIGHT}
        colorsDark={EPL_BEAMS_DARK}
        // Sits under the sticky header+ticker, so the hero fills what's left
        // of the viewport rather than a full 100vh that pushes the CTA under
        // the fold. svh, not vh, so mobile browser chrome doesn't overshoot.
        // Underscores are Tailwind's escape for the spaces calc() requires
        // around its `-` operator; `calc(100svh-var(…))` is invalid CSS.
        className="min-h-[calc(100svh_-_var(--spacing-header))] bg-bg-primary md:min-h-[calc(100svh_-_var(--spacing-header-desktop))] dark:bg-bg-primary"
      >
        <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-8 px-4 py-12 text-center md:gap-10 md:py-16">
          <h1 className="sr-only">{HEADLINE}</h1>

          {/* Glassy shell so the beams read through the board instead of the
              component's opaque default panel. */}
          <TextFlippingBoard
            text={HEADLINE}
            className="border border-black/10 bg-white/60 backdrop-blur-md dark:border-white/10 dark:bg-neutral-900/50"
          />

          <p className="max-w-xl text-base leading-relaxed text-text-secondary md:text-lg">
            Let Flickstat find the moves your team is missing.
          </p>

          {/* TODO: no destination yet — the analyse flow doesn't exist. This is
              deliberately an inert <button> rather than a Link to a route that
              404s; give it an onClick (needs a "use client" hero) or swap it
              for a Link once the entry point is decided. */}
          <RippleButton
            type="button"
            // Neon mint ripple on the purple/violet fill — the third PL colour,
            // and the only one with enough contrast to show inside the button.
            rippleColor="#00ff85"
            className="border-transparent bg-league-primary px-8 py-3.5 text-base font-semibold tracking-tight text-white shadow-lg shadow-league-primary/25 transition-transform hover:scale-[1.02] active:scale-[0.99]"
          >
            Analyse My Team
          </RippleButton>
        </div>
      </BeamsBackground>
    </div>
  );
}
