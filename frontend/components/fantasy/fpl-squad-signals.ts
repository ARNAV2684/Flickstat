import type { FplSquadPlayer } from "@/lib/queries/fpl-team";

/**
 * What is worth a manager's attention in their own fifteen, as plain data.
 *
 * ONE DEFINITION OF "FLAGGED", READ BY THREE THINGS: the badge on each pitch
 * card, the "N flagged in your XI" button in the deadline strip, and the
 * suggestion chips in the dossier's empty state. If those three disagreed —
 * the strip counting a 75% player the card does not badge — the page would
 * contradict itself in the one place it is trying to raise an alarm.
 *
 * NOT A CLIENT MODULE, AND THE OUTPUT IS SERIALISABLE ON PURPOSE. The page
 * works these out on the server from the squad and hands the client
 * components only ids, names and short strings. The squad itself never
 * crosses into the bundle — the same rule `FplDossierColumn` keeps.
 */

export type FplFlagLevel = "doubt" | "out";

export interface FplFlag {
  level: FplFlagLevel;
  /** What the badge prints: `"75%"`, or `"Out"` when FPL gives no chance. */
  text: string;
  /** FPL's status in words, for the accessible name: "Injured", "Doubtful". */
  label: string;
}

const STATUS_LABEL: Record<string, string> = {
  d: "Doubtful",
  i: "Injured",
  s: "Suspended",
  u: "Unavailable",
  n: "Not available",
};

/**
 * Flagged means FPL says something other than "available", OR puts his chance
 * of playing below 100. The second half matters: a player back from injury can
 * be `a` with a 75% chance for a week, and that is exactly the one to check.
 *
 * OUT VERSUS DOUBT. A 0% chance, or a non-available status with no chance at
 * all, is out — red. Anything else that is flagged is a doubt — amber. FPL's
 * own app splits 25/50/75 further; at badge size that is three shades of the
 * same warning, and the percentage on the badge already says which.
 */
export function fplFlag(
  player: Pick<FplSquadPlayer, "status" | "chance_next">,
): FplFlag | null {
  const { status, chance_next: chance } = player;
  const statusFlagged = status !== "a";
  const chanceFlagged = chance !== null && chance < 100;
  if (!statusFlagged && !chanceFlagged) return null;

  const out = chance === 0 || (chance === null && status !== "d");
  return {
    level: out ? "out" : "doubt",
    text: chance !== null ? `${chance}%` : out ? "Out" : "Doubt",
    label: STATUS_LABEL[status] ?? (out ? "Unavailable" : "Doubtful"),
  };
}

/** The flagged starters, in pitch order — the strip's count and its target. */
export interface FplFlaggedStarter {
  elementId: number;
  name: string;
  /** The same flag the card badges. */
  flag: FplFlag;
  /** FPL's own news, or the flag in words when it sent none. */
  detail: string;
  /** The face beside his name — what `FplFace` takes. */
  fplCode: number;
  photoUrl: string | null;
  positionShort: string;
  teamColour: string | null;
}

/** "Knock - 75% chance of playing", or the same thing built from the flag. */
function flagDetail(p: FplSquadPlayer, flag: FplFlag): string {
  if (p.news) return p.news;
  return flag.text.endsWith("%")
    ? `${flag.label} · ${flag.text} chance of playing`
    : flag.label;
}

export function flaggedStarters(xi: FplSquadPlayer[]): FplFlaggedStarter[] {
  return xi
    .filter((p) => p.isKnown && fplFlag(p) !== null)
    .map((p) => {
      const flag = fplFlag(p)!;
      return {
        elementId: p.fpl_element_id,
        name: p.web_name,
        flag,
        detail: flagDetail(p, flag),
        fplCode: p.fpl_code,
        photoUrl: p.photo_url ?? null,
        positionShort: p.position_short,
        teamColour: p.team_colour ?? null,
      };
    });
}

/**
 * A one-click way into the dossier, with a one-word reason.
 *
 * `reason` is the word on the chip; `detail` is the sentence behind it, for
 * the title and the accessible name — "Fixtures" on its own does not say
 * whether they are good or bad.
 */
export interface FplDossierSuggestion {
  elementId: number;
  name: string;
  reason: "Flagged" | "Fixtures" | "Selling" | "Form";
  detail: string;
  /** Printed beside the name in the player rail. */
  clubShort: string;
  /** Raw club hex — lift it with `lightenIfVisible` before drawing. */
  teamColour: string | null;
  /** The face in the rail's avatar — the same three `FplPlayerPhoto` takes. */
  fplCode: number;
  photoUrl: string | null;
  positionShort: string;
}

/** Below this, "being sold" is noise on a game with eleven million players. */
const SELLING_FLOOR = 20_000;
/** FPL form at or under which a starter is worth a second look. */
const LOW_FORM = 3;
/** Average FDR at or above which a run is worth pointing at. 3 is neutral. */
const TOUGH_RUN = 3.5;

function compact(n: number): string {
  return n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1)}m`
    : `${Math.round(n / 1000)}k`;
}

/**
 * Up to three of the fifteen worth opening first — at most one per reason, and
 * never the same player twice.
 *
 * EVERY INPUT IS ALREADY ON THE SQUAD. Status and chance for the flag, the
 * pill fixtures' difficulty for the run, and this gameweek's transfer counts
 * for the selling pressure.
 *
 * "SELLING", NOT "FALLING PRICE", AND THAT IS HONESTY RATHER THAN WORDING. The
 * squad rows carry no price-change field — `cost_change_event` lives on the
 * candidate rows the dossier fetches, not on these. Net transfers out is what
 * drives an FPL price fall, so it is the signal ahead of one, and the chip says
 * what it actually measured.
 *
 * THE FIXTURE RUN SKIPS FINISHED MATCHES. The pills cover this gameweek and the
 * next two; on a Monday most of this week's are played, and a hard fixture
 * already lost is not a reason to look at someone now.
 */
export function dossierSuggestions(
  xi: FplSquadPlayer[],
  bench: FplSquadPlayer[],
): FplDossierSuggestion[] {
  const pool = [...xi, ...bench].filter((p) => p.isKnown);
  const picked: FplDossierSuggestion[] = [];
  const taken = new Set<number>();
  const add = (
    p: FplSquadPlayer,
    s: Pick<FplDossierSuggestion, "reason" | "detail">,
  ) => {
    picked.push({
      ...s,
      elementId: p.fpl_element_id,
      name: p.web_name,
      clubShort: p.club_short,
      teamColour: p.team_colour ?? null,
      fplCode: p.fpl_code,
      photoUrl: p.photo_url ?? null,
      positionShort: p.position_short,
    });
    taken.add(p.fpl_element_id);
  };

  // Starters first, because a flagged starter costs points if nobody acts.
  const flagged = pool.find((p) => fplFlag(p) !== null);
  if (flagged) {
    add(flagged, {
      reason: "Flagged",
      detail: flagDetail(flagged, fplFlag(flagged)!),
    });
  }

  let toughest: { p: FplSquadPlayer; avg: number } | null = null;
  for (const p of xi) {
    if (!p.isKnown || taken.has(p.fpl_element_id)) continue;
    const upcoming = p.fixtures.filter(
      (f) => !f.finished && f.difficulty !== null,
    );
    if (upcoming.length < 2) continue;
    const avg =
      upcoming.reduce((sum, f) => sum + (f.difficulty ?? 0), 0) /
      upcoming.length;
    if (avg >= TOUGH_RUN && (toughest === null || avg > toughest.avg)) {
      toughest = { p, avg };
    }
  }
  if (toughest) {
    add(toughest.p, {
      reason: "Fixtures",
      detail: `Toughest run in your XI — average difficulty ${toughest.avg.toFixed(1)} of 5`,
    });
  }

  let selling: { p: FplSquadPlayer; net: number } | null = null;
  for (const p of pool) {
    if (taken.has(p.fpl_element_id)) continue;
    const net = (p.transfers_out_event ?? 0) - (p.transfers_in_event ?? 0);
    if (net >= SELLING_FLOOR && (selling === null || net > selling.net)) {
      selling = { p, net };
    }
  }
  if (selling) {
    add(selling.p, {
      reason: "Selling",
      detail: `${compact(selling.net)} more managers sold than bought this gameweek — a price fall usually follows`,
    });
  }

  // LOW FORM FILLS THE LAST SLOT, and only when one is free. It is the
  // weakest of the four signals — form is a 30-day average, and a starter can
  // be on a cold run for reasons that change next week — so it never displaces
  // one of the three above.
  if (picked.length < 3) {
    let cold: { p: FplSquadPlayer; form: number } | null = null;
    for (const p of xi) {
      if (!p.isKnown || taken.has(p.fpl_element_id) || p.form == null) continue;
      const form = Number(p.form);
      if (form <= LOW_FORM && (cold === null || form < cold.form)) {
        cold = { p, form };
      }
    }
    if (cold) {
      add(cold.p, {
        reason: "Form",
        detail: `Lowest form in your XI — ${cold.form.toFixed(1)} points a game over the last month`,
      });
    }
  }

  return picked;
}
