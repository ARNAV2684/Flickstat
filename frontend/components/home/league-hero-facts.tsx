"use client";

import { TextLoop } from "@/components/motion-primitives/text-loop";

/**
 * The rotating line under the wordmark on a league hub.
 *
 * The hero band is ~200px of gradient and crest watermark carrying two lines
 * of static text, so most of it was empty. This fills the space the way the
 * World Cup hub does (wc-hero-ticker.tsx): one fact at a time, rotating,
 * every number pulled from the same data the page renders below.
 *
 * Facts are BUILT ON THE SERVER and passed in as strings, not computed here.
 * That keeps the numbers on the same cached reads the sections below already
 * use, and means an empty list renders nothing at all rather than a component
 * that has to decide what to say when it has no data.
 */

/** Bold the number without giving it the accent colour — same weight as a
 *  name, so a line reads as a sentence rather than a stat block. */
function Num({ children }: { children: React.ReactNode }) {
  return <span className="text-text-primary font-semibold">{children}</span>;
}

export interface HeroFact {
  /** Stable key for React. */
  id: string;
  /** Sentence split around its numbers, so only the numbers get emphasised. */
  parts: Array<{ text: string; num?: boolean }>;
}

export function LeagueHeroFacts({ facts }: { facts: HeroFact[] }) {
  if (facts.length === 0) return null;

  const items = facts.map((f) => (
    <span key={f.id} className="inline">
      {f.parts.map((p, i) =>
        p.num ? <Num key={i}>{p.text}</Num> : <span key={i}>{p.text}</span>,
      )}
    </span>
  ));

  return (
    <div className="mt-3 px-4">
      {/* whitespace-normal overrides TextLoop's default nowrap so a long line
          wraps on mobile instead of overflowing; max-width keeps the wrapped
          lines tidy and centred under the wordmark. */}
      <TextLoop
        interval={5}
        className="block whitespace-normal max-w-[32rem] mx-auto text-[12px] md:text-[13px] leading-snug text-text-primary/45"
      >
        {items}
      </TextLoop>
    </div>
  );
}
