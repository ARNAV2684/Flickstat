import type {
  FplProfileCurrent,
  FplProfileGw,
} from "@/lib/queries/fpl-profile";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import {
  meanDifficulty,
  MIN_MINUTES_FOR_PER_90,
  perNinety,
  ratio,
} from "@/lib/utils/fpl-stats";

/**
 * The FPL panel's READINGS — what the numbers say, as opposed to the numbers.
 *
 * The panel used to print every figure the game publishes at the same weight
 * and leave the reader to do the arithmetic. This module is that arithmetic,
 * done once: which weeks paid, how often he starts, what a manager should take
 * from the run of fixtures. No React, no queries — every function takes the
 * profile and returns plain data, so the components only decide how it looks.
 */

// ─── Tips ──────────────────────────────────────────────────────────────────

/**
 * What a stat MEANS, for the card's explain-on-hover/tap bubbles
 * (`fpl-stat-tip.tsx`). Plain strings so a server component can hand it to
 * the client bubble.
 *
 *   term  the name, as the bubble's heading
 *   body  the definition — true of every player
 *   note  what it says about THIS player, when there is something to add
 */
export interface Tip {
  term: string;
  body: string;
  note?: string;
}

// ─── Point tiers ────────────────────────────────────────────────────────────

/**
 * What a gameweek score MEANS to a manager, in four buckets.
 *
 * 4+ is a "return" because it is the first score an appearance alone cannot
 * reach: 2 for playing, plus at most a stray bonus point or a save point.
 * Anything from a goal, an assist, a clean sheet or a DefCon payout clears it.
 * 10+ is the conventional haul. Both are thresholds of OUR reading, not FPL
 * rules, which is why they live here and nowhere else.
 */
export const RETURN_AT = 4;
export const HAUL_AT = 10;

export type GwTier = "pending" | "dnp" | "negative" | "blank" | "return" | "haul";

/** A history round, with whether its stats have actually landed. */
export interface FormGw extends FplProfileGw {
  pending: boolean;
}

/**
 * The history, with its not-yet-swept tail marked.
 *
 * THE TWO SOURCES RUN ON DIFFERENT CLOCKS. `raw_fpl_element_history` is swept
 * weekly and can hold a row for the latest fixture before its stats are in —
 * minutes 0, points 0 — while the element row (`row.minutes`), refreshed
 * nightly, already counts that match. Read naively, a player who played all
 * ninety shows "didn't play" in the most recent and most-looked-at tile.
 *
 * So: if the season's minutes exceed what the history adds up to, the
 * trailing zero-minute rounds are where the difference went, and they are
 * PENDING rather than missed. A genuine DNP leaves no gap and is untouched.
 * Pending rounds are excluded from every count below.
 */
export function formHistory(profile: FplProfileCurrent): FormGw[] {
  const out = profile.history.map((g) => ({ ...g, pending: false }));
  const swept = out.reduce((sum, g) => sum + g.minutes, 0);
  if (profile.row.minutes > swept) {
    for (let i = out.length - 1; i >= 0 && out[i].minutes === 0; i--) {
      out[i].pending = true;
    }
  }
  return out;
}

export function gwTier(gw: Pick<FormGw, "minutes" | "totalPoints" | "pending">): GwTier {
  if (gw.pending) return "pending";
  if (gw.minutes === 0) return "dnp";
  if (gw.totalPoints < 0) return "negative";
  if (gw.totalPoints >= HAUL_AT) return "haul";
  if (gw.totalPoints >= RETURN_AT) return "return";
  return "blank";
}

export interface Consistency {
  /** Rounds he got on the pitch. */
  played: number;
  returns: number;
  hauls: number;
  blanks: number;
  /** Rounds his club played and he did not. */
  missed: number;
  /** returns / played. Null before he has played. */
  returnRate: number | null;
}

/**
 * How often he pays, across every round of the season.
 *
 * THIS IS THE ANSWER TO "TOTAL POINTS CAN MISLEAD". 68 points from two hauls
 * and eleven blanks and 68 points from a steady six a week are different
 * assets, and only the per-round split can tell them apart. A haul counts as a
 * return too — `returns` is "weeks worth having him", `hauls` the subset that
 * won a mini-league.
 */
export function consistency(history: FormGw[]): Consistency {
  let played = 0;
  let returns = 0;
  let hauls = 0;
  let missed = 0;
  for (const gw of history) {
    const tier = gwTier(gw);
    if (tier === "pending") continue;
    if (tier === "dnp") {
      missed++;
      continue;
    }
    played++;
    if (tier === "return" || tier === "haul") returns++;
    if (tier === "haul") hauls++;
  }
  return {
    played,
    returns,
    hauls,
    blanks: played - returns,
    missed,
    returnRate: ratio(returns, played),
  };
}

// ─── Minutes ────────────────────────────────────────────────────────────────

export interface MinutesRead {
  /** Average minutes when he starts — whether he lasts or comes off on 60. */
  perStart: number | null;
  /** Season starts, from the element row. */
  starts: number;
  /**
   * Starts and appearances counted from the SETTLED history, as a pair. Both
   * come from one source so the pair can never read "13/12" — the element row
   * and the history sweep are routinely a gameweek apart. Null without history.
   */
  historyStarts: number | null;
  played: number | null;
  /** Starts across the last `recentRounds` rounds his club played. */
  recentStarts: number;
  recentRounds: number;
}

/** How many recent rounds the "is he nailed" read looks at. */
export const RECENT_ROUNDS = 5;

export function minutesRead(profile: FplProfileCurrent): MinutesRead {
  const { row } = profile;
  const settled = formHistory(profile).filter((g) => !g.pending);
  const recent = settled.slice(-RECENT_ROUNDS);
  const none = settled.length === 0;
  return {
    perStart: ratio(row.minutes, row.starts),
    starts: row.starts,
    historyStarts: none ? null : settled.filter((g) => g.starts > 0).length,
    played: none ? null : settled.filter((g) => g.minutes > 0).length,
    recentStarts: recent.filter((g) => g.starts > 0).length,
    recentRounds: recent.length,
  };
}

// ─── Signals ────────────────────────────────────────────────────────────────

export type SignalTone = "up" | "down";

export interface Signal {
  key: string;
  label: string;
  tone: SignalTone;
  /** The rule behind the chip, and what it found for this player. */
  tip: Tip;
}

/** A chip row longer than this stops being read and starts being skimmed. */
const MAX_SIGNALS = 3;

/**
 * The handful of things a manager would SAY about this player — "nailed",
 * "kind run", "on pens" — derived from the numbers rather than written by
 * anyone, so they cannot go stale.
 *
 * EVERY SIGNAL IS EARNED. Nothing is said about a player who is merely
 * average on an axis: no "Mixed run", no "Steady form". A chip that appears on
 * every page is wallpaper, so each rule below fires only at the tails, and an
 * ordinary player can legitimately get none.
 *
 * ORDER IS PRIORITY. Minutes first, because whether he plays is prior to every
 * other reason to own him; price last, because it matters to holders and to
 * nobody else.
 */
export function signals(profile: FplProfileCurrent): Signal[] {
  const { row, defcon } = profile;
  const out: Signal[] = [];
  const mins = minutesRead(profile);

  // Minutes. Three rounds is the least that says anything.
  if (mins.recentRounds >= 3) {
    if (mins.recentStarts === mins.recentRounds) {
      out.push({
        key: "nailed",
        label: `Started last ${mins.recentRounds}`,
        tone: "up",
        tip: { term: `Started last ${mins.recentRounds}`, body: `Counts his starts across his club's last ${mins.recentRounds} gameweeks. Shown when he started every one — the first thing a pick needs is to play.` },
      });
    } else if (mins.recentStarts * 2 <= mins.recentRounds) {
      out.push({
        key: "rotation",
        label: `${mins.recentStarts} of ${mins.recentRounds} starts`,
        tone: "down",
        tip: { term: `${mins.recentStarts} of ${mins.recentRounds} starts`, body: `Counts his starts across his club's last ${mins.recentRounds} gameweeks. Shown when he started half or fewer of them.`, note: `Started only ${mins.recentStarts} of his club's last ${mins.recentRounds} gameweeks — a rotation risk` },
      });
    }
  }

  // Fixtures. FPL's scale is 1–5 but real fixtures sit between 2 and 5, so a
  // 2.5 average is genuinely kind and 3.5 genuinely hard.
  const run = meanDifficulty(row.fixtures);
  if (run != null && row.fixtures.length >= 3) {
    if (run <= 2.5) {
      out.push({
        key: "kind-run",
        label: "Kind fixtures",
        tone: "up",
        tip: { term: "Kind fixtures", body: "FPL rates every fixture from 1 (easiest) to 5 (hardest). Shown when his next run averages 2.5 or lower.", note: `Average FPL difficulty ${run.toFixed(1)} over the next ${row.fixtures.length}` },
      });
    } else if (run >= 3.5) {
      out.push({
        key: "tough-run",
        label: "Tough fixtures",
        tone: "down",
        tip: { term: "Tough fixtures", body: "FPL rates every fixture from 1 (easiest) to 5 (hardest). Shown when his next run averages 3.5 or higher.", note: `Average FPL difficulty ${run.toFixed(1)} over the next ${row.fixtures.length}` },
      });
    }
  }

  // Form against his own season, not against the league: a 6.0 is hot for a
  // £4.5m defender and cold for a £14m forward.
  if (row.form != null && row.points_per_game != null && row.points_per_game > 0) {
    if (row.form >= row.points_per_game + 1.5 && row.form >= 5) {
      out.push({
        key: "form-up",
        label: "In form",
        tone: "up",
        tip: { term: "In form", body: "His 30-day form against his own season average. Shown when form is at least 1.5 points a game higher, and 5 or more.", note: `Form ${row.form.toFixed(1)} against a season average of ${row.points_per_game.toFixed(1)} a game` },
      });
    } else if (row.form <= row.points_per_game - 1.5) {
      out.push({
        key: "form-down",
        label: "Form dipping",
        tone: "down",
        tip: { term: "Form dipping", body: "His 30-day form against his own season average. Shown when form is 1.5 points a game or more below it.", note: `Form ${row.form.toFixed(1)} against a season average of ${row.points_per_game.toFixed(1)} a game` },
      });
    }
  }

  // DefCon: a payout in most of his matches is a points floor.
  if (defcon && defcon.apps >= 3 && defcon.hits * 2 >= defcon.apps) {
    out.push({
      key: "defcon",
      label: "DefCon regular",
      tone: "up",
      tip: { term: "DefCon regular", body: "The defensive contribution bonus pays 2 points a match. Shown when he has earned it in at least half the matches he played — a steady points floor.", note: `Cleared the defensive contribution bar in ${defcon.hits} of ${defcon.apps} matches` },
    });
  }

  if (row.penalties_order === 1) {
    out.push({
      key: "pens",
      label: "On penalties",
      tone: "up",
      tip: { term: "On penalties", body: "From FPL's penalty order for his club. First choice takes them whenever he is on the pitch." },
    });
  }

  if (row.cost_change_event != null && row.cost_change_event !== 0) {
    const rising = row.cost_change_event > 0;
    const by = Math.abs(row.cost_change_event).toFixed(1);
    out.push({
      key: "price",
      label: rising ? `Price up £${by}m` : `Price down £${by}m`,
      tone: rising ? "up" : "down",
      tip: { term: rising ? `Price up £${by}m` : `Price down £${by}m`, body: "FPL prices move £0.1m at a time, pushed by managers buying and selling him.", note: `Price ${rising ? "rose" : "fell"} by £${by}m this gameweek` },
    });
  }

  return out.slice(0, MAX_SIGNALS);
}

// ─── The position lens ──────────────────────────────────────────────────────

export interface LensStat {
  key: string;
  label: string;
  value: string;
  /** The evidence under the figure: the total behind a rate, the xG behind goals. */
  sub: string;
  tip: Tip;
}

export interface PositionLens {
  /** "What matters for a defender" — names the frame before the numbers. */
  heading: string;
  stats: LensStat[];
}

const fixed = (v: number | null | undefined, dp: number) =>
  v == null ? "—" : v.toFixed(dp);

/**
 * A rate when he has played enough for one, else the season total with the
 * label saying so. The panel never prints a per-90 off two substitute
 * appearances — see `MIN_MINUTES_FOR_PER_90`. The tip says which one the
 * reader is looking at, because the label alone changes by three characters.
 */
function rateOrTotal(
  key: string,
  name: string,
  total: number | null,
  minutes: number,
  dp: number,
  body: string,
  sub: string,
): LensStat {
  const rate = perNinety(total, minutes);
  return rate == null
    ? {
        key,
        label: name,
        value: fixed(total, dp),
        sub: "Season total",
        tip: {
          term: name,
          body,
          note: `Shown as a season total until he has played ${MIN_MINUTES_FOR_PER_90} minutes — a per-90 off a few appearances would mislead.`,
        },
      }
    : {
        key,
        label: `${name} / 90`,
        value: rate.toFixed(dp),
        sub,
        tip: {
          term: `${name} per 90`,
          body,
          note: `${fixed(total, dp)} across ${minutes.toLocaleString()} minutes, scaled to a full match.`,
        },
      };
}

function ordinal(n: number): string {
  const s = n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th";
  return `${n}${s}`;
}

function csStat(row: FplCandidate, pointsEach: number): LensStat {
  const rate = ratio(row.clean_sheets, row.starts);
  return {
    key: "clean_sheets",
    label: "Clean sheets",
    value: String(row.clean_sheets ?? 0),
    sub: rate == null ? "No starts yet" : `${Math.round(rate * 100)}% of starts`,
    tip: {
      term: "Clean sheets",
      body: `A match where his side conceded nothing while he played 60 minutes or more. Worth ${pointsEach} points at his position.`,
      note:
        rate == null
          ? undefined
          : `${row.clean_sheets ?? 0} from ${row.starts} starts — ${Math.round(rate * 100)}% of the games he started.`,
    },
  };
}

function bonusStat(row: FplCandidate): LensStat {
  return {
    key: "bonus",
    label: "Bonus",
    value: String(row.bonus ?? 0),
    sub: row.bps == null ? "—" : `${row.bps} BPS`,
    tip: {
      term: "Bonus",
      body: "The 3, 2 and 1 extra points FPL gives the three best players in every match, ranked by its Bonus Points System (BPS) score.",
      note: row.bps == null ? undefined : `${row.bonus ?? 0} bonus points from a season BPS of ${row.bps}.`,
    },
  };
}

/** xG and xA, said once so every position's tip uses the same words. */
const XGI_BODY =
  "Expected goal involvements: expected goals plus expected assists. How many goals and assists his chances and passes were worth, whatever actually went in.";

/**
 * The three figures that decide a player AT THIS POSITION.
 *
 * FPL scores the four positions differently, so one fixed set of headline
 * numbers is wrong for three of them — xG means nothing for a keeper, saves
 * nothing for a striker. These are the primary factors from the scoring table
 * in FPL_PLAYER_DOSSIER_PLAN.md §0.5; the full position block is still in the
 * breakdown below the card for anyone who wants the rest.
 *
 * DefCon is NOT a stat here for DEF and MID: it gets its own tracker, because
 * "how many times did he hit it" is a count over matches and needs the match
 * strip to be read honestly.
 */
export function positionLens(profile: FplProfileCurrent): PositionLens | null {
  const { row, position } = profile;
  const xgi = row.expected_goal_involvements;

  switch (position) {
    case "GKP":
      return {
        heading: "What matters for a goalkeeper",
        stats: [
          rateOrTotal(
            "saves",
            "Saves",
            row.saves,
            row.minutes,
            1,
            "Shots he stopped. FPL pays a keeper 1 point for every 3 saves in a match, so a busy keeper on a weak side can outscore one behind a good defence.",
            `${row.saves ?? 0} saves`,
          ),
          csStat(row, 4),
          bonusStat(row),
        ],
      };
    case "DEF":
      return {
        heading: "What matters for a defender",
        stats: [
          csStat(row, 4),
          rateOrTotal(
            "xgi",
            "xGI",
            xgi,
            row.minutes,
            2,
            `${XGI_BODY} For a defender it is the attacking threat that separates one from another.`,
            `${row.goals}G · ${row.assists}A`,
          ),
          bonusStat(row),
        ],
      };
    case "MID":
      return {
        heading: "What matters for a midfielder",
        stats: [
          rateOrTotal(
            "xgi",
            "xGI",
            xgi,
            row.minutes,
            2,
            XGI_BODY,
            `${fixed(xgi, 1)} xGI total`,
          ),
          {
            key: "goals",
            label: "Goals",
            value: String(row.goals),
            sub: `${fixed(row.expected_goals, 1)} xG`,
            tip: {
              term: "Goals",
              body: "5 points each for a midfielder. xG underneath is how many goals his chances were worth — far above it tends not to last.",
              note:
                row.expected_goals == null
                  ? undefined
                  : `${row.goals} scored from ${row.expected_goals.toFixed(1)} expected.`,
            },
          },
          {
            key: "assists",
            label: "Assists",
            value: String(row.assists),
            sub: `${fixed(row.expected_assists, 1)} xA`,
            tip: {
              term: "Assists",
              body: "3 points each at any position. xA underneath is how many assists his passes were worth, whether or not the shot went in.",
              note:
                row.expected_assists == null
                  ? undefined
                  : `${row.assists} made from ${row.expected_assists.toFixed(1)} expected.`,
            },
          },
        ],
      };
    case "FWD": {
      const diff =
        row.expected_goals == null ? null : row.goals - row.expected_goals;
      return {
        heading: "What matters for a forward",
        stats: [
          rateOrTotal(
            "xg",
            "xG",
            row.expected_goals,
            row.minutes,
            2,
            "Expected goals: how many goals his chances were worth, from where and how each shot was taken. The figure a striker lives on.",
            `${fixed(row.expected_goals, 1)} xG total`,
          ),
          {
            key: "goals",
            label: "Goals",
            value: String(row.goals),
            sub:
              diff == null
                ? "—"
                : `${diff >= 0 ? "+" : "−"}${Math.abs(diff).toFixed(1)} vs xG`,
            tip: {
              term: "Goals",
              body: "4 points each for a forward. The figure underneath is goals minus xG: how far his finishing is running above or below his chances. Big gaps either way tend to close.",
              note:
                diff == null
                  ? undefined
                  : `${row.goals} scored from ${row.expected_goals!.toFixed(1)} expected.`,
            },
          },
          {
            key: "penalties",
            label: "Penalties",
            value: row.penalties_order == null ? "—" : ordinal(row.penalties_order),
            sub: row.penalties_order == null ? "Not a taker" : "In the order",
            tip: {
              term: "Penalties",
              body: "His place in his club's penalty order, from FPL. 1st takes them whenever he is on the pitch; lower down only when those above are off.",
            },
          },
        ],
      };
    }
    default:
      return null;
  }
}
