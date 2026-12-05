/**
 * Plain-English definitions for the FPL jargon the team page prints.
 *
 * ONE PLACE, because the same term appears in several surfaces — xGI in the
 * player rail and as a workspace column header — and two wordings of one
 * definition read as two different stats.
 *
 * Shown INLINE by `FplTermTip` (a disclosure that pushes content down, not a
 * hover bubble): FANTASY_UI_UX.md §11 lists "jargon is tooltip-only" as a pain
 * point, because a hover tip is invisible on touch and easy to miss on desktop.
 *
 * Pure data; safe to import from client components.
 */

export interface FplGlossaryEntry {
  /** As printed on the page. */
  term: string;
  /** What the abbreviation stands for, or a short gloss. */
  full: string;
  /** Two or three sentences, no jargon of its own. */
  body: string;
}

export const FPL_GLOSSARY = {
  xgi: {
    term: "xGI",
    full: "expected goal involvement",
    body: "Expected goals plus expected assists: what his shots and passes were worth, based on how often chances like them become goals. A high xGI with few returns often means points are due.",
  },
  bps: {
    term: "BPS",
    full: "Bonus Points System",
    body: "The score FPL gives every player in a match from 30+ actions. The top three BPS in each match get 3, 2 and 1 bonus points.",
  },
  dc: {
    term: "DC",
    full: "defensive contributions",
    body: "Clearances, blocks, interceptions and tackles — midfielders and forwards also count recoveries. Reaching 10 in a match as a defender, or 12 as a midfielder or forward, earns 2 points. Goalkeepers can't earn them.",
  },
  stretch: {
    term: "Stretch budget",
    full: "look above your budget",
    body: "Shows players up to £0.1m, £0.2m or £0.5m more than you can spend now — for when you could free up money by selling someone else as well. “Exact” sticks to your current budget.",
  },
  subs: {
    term: "Sub order",
    full: "who comes on first",
    body: "If a starter plays no minutes, your 1st sub replaces him, then the 2nd, then the 3rd — skipping anyone who would leave you below 3 defenders, 2 midfielders or 1 forward. Your sub goalkeeper only ever replaces your goalkeeper.",
  },
} as const satisfies Record<string, FplGlossaryEntry>;

export type FplGlossaryKey = keyof typeof FPL_GLOSSARY;
