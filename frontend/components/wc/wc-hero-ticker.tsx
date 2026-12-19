"use client";

import { TextLoop } from "@/components/motion-primitives/text-loop";
import { lightenIfVisible } from "@/lib/utils/match-colors";

interface WcHeroTickerProps {
  /** Spain's DB primary colour (wc_teams.colour_primary) — lifted for
   *  legibility on the dark bg, same recipe as the champion celebration
   *  toast. Falls back to Spain's known red if the champion row is missing. */
  colourPrimary: string | null;
}

/** Bold, semibold number — matches the weight of a name without the accent. */
function Num({ children }: { children: React.ReactNode }) {
  return <span className="text-text-primary text-label-small md:text-label-medium">{children}</span>;
}

/**
 * The hub's rotating ticker, permanently retired from the tournament-wide
 * "Did you know?" facts (get_wc_fun_facts / get_wc_qf_facts) now that the
 * tournament is over — every line is now a curated Spain fact from the
 * actual road to the title (team page Analytics/Highlights tabs + the
 * Final's live events). `Es` marks every Spain/Spanish-player mention in
 * the team's lifted DB red with a matching red glow — the "world champions"
 * treatment — so the accent reads consistently across all 7 lines. Colour
 * is DB-driven at request time, so this stays inline style (no static
 * Tailwind class can embed a runtime hex).
 */
export function WcHeroTicker({ colourPrimary }: WcHeroTickerProps) {
  const accent = lightenIfVisible(colourPrimary ?? "#AA151B");

  function Es({ children }: { children: React.ReactNode }) {
    return (
      <span
        className="text-label-small md:text-label-medium"
        style={{
          color: accent,
          textShadow: `0 0 6px ${accent}aa, 0 0 14px ${accent}55`,
        }}
      >
        {children}
      </span>
    );
  }

  const items: React.ReactNode[] = [
    <span key="yamal" className="inline">
      <Es>Lamine Yamal</Es>, just <Num>19</Num>, went toe-to-toe with Messi in
      the Final and lifted the trophy for <Es>Spain</Es>!
    </span>,

    <span key="history" className="inline">
      History repeats itself: <Es>Ferran Torres</Es> struck in extra time to
      win the Final for <Es>Spain</Es> — just like <Es>Iniesta</Es>&apos;s
      extra-time winner back in 2010!
    </span>,

    <span key="press-height" className="inline">
      No team pressed higher than <Es>Spain</Es> — their <Num>44.6</Num>{" "}
      average press line was best of all 48 nations!
    </span>,

    <span key="ppda" className="inline">
      <Es>Spain</Es> allowed just <Num>8.81</Num> passes before winning the
      ball back — the 3rd most aggressive press of the tournament!
    </span>,

    <span key="chances" className="inline">
      <Es>Spain</Es> carved out <Num>103</Num> chances this World Cup — half
      of them from down the left flank!
    </span>,

    <span key="def-third" className="inline">
      Just <Num>33%</Num> of <Es>Spain</Es>&apos;s defensive actions came in
      their own third — relentlessly camped in the opponent&apos;s half!
    </span>,

    <span key="titles" className="inline">
      It&apos;s <Es>Spain</Es>&apos;s <Num>2nd</Num> World Cup title, joining
      2010 in the trophy cabinet!
    </span>,
  ];

  return (
    <div className="mt-3 px-4 text-center text-body-small md:text-body-medium text-text-primary/45 min-h-[1.5rem]">
      {/* whitespace-normal overrides TextLoop's default nowrap so long lines
          wrap (instead of overflowing the viewport) on mobile; max-width keeps
          wrapped lines tidy and centred. */}
      <TextLoop interval={4} className="block whitespace-normal max-w-[34rem] mx-auto">
        {items}
      </TextLoop>
    </div>
  );
}
