import type { ReactNode } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import {
  meanDifficulty,
  netMovement,
  perNinety,
  ratio,
} from "@/lib/utils/fpl-stats";
import { DASH, num, priceDelta } from "../cells";
import { FplFixturePill } from "../fpl-fixture-pill";
import { FplTrendLine } from "../replacements/trend-line";

/**
 * THE METRIC REGISTRY. Every number in the "About the player" panel is one
 * entry in one of the five arrays at the bottom of this file, and nothing else
 * knows what the metrics are.
 *
 * `dossierSections(position)` is the only export the panel uses. Adding a
 * metric is one object; moving one between positions is one line. If a metric
 * needs behaviour `DossierMetric` cannot express, WIDEN THE TYPE — do not
 * branch on `key` inside the renderer. That rule is why
 * `replacements/columns.tsx` has stayed maintainable across four migrations,
 * and it is the only thing keeping this file from becoming a component.
 *
 *
 * WHY THIS IS NOT `REPLACEMENT_COLUMNS`, AND MUST NOT BE MERGED WITH IT.
 *
 * They look like the same registry and answer different questions. A table
 * column's `key` is a CONTRACT WITH THE DATABASE — it is sent to
 * `get_fpl_replacement_candidates` and matched against that function's sort
 * whitelist — and it needs `higherIsBetter`, an `align` and a width budget of
 * about four characters. A dossier metric has no sort at all (there is one
 * row), needs a sentence of meaning, and has room for a longer label. Merging
 * them produces a type where half the fields are null in each use, and the
 * next person adding a table column would have to invent its dossier blurb.
 *
 * What IS shared, and should stay shared: the cell helpers in `../cells` and
 * the derivations in `lib/utils/fpl-stats`. The table sorts its fixture column
 * on the same `meanDifficulty` this panel prints, which is what stops the two
 * disagreeing about how kind a run is.
 *
 *
 * THE POSITION SPLIT IS THE WHOLE POINT OF THE FILE.
 *
 * FPL scores the four buckets differently, so the same number means a
 * different thing in each — see §0.5 of FPL_PLAYER_DOSSIER_PLAN.md for the
 * scoring table these sets are derived from. The consequences worth restating
 * where someone will edit them:
 *
 *   · SAVES ARE HALF A GOALKEEPER'S SCORE and correlate NEGATIVELY with clean
 *     sheets. A keeper behind a leaky defence can out-score one behind a good
 *     defence, so a GKP panel showing only clean sheets is actively
 *     misleading. Both are on it, and both as rates.
 *   · A DEFENDER'S ATTACKING RETURNS ARE THE DIFFERENTIATOR. Every starting
 *     defender gets similar clean-sheet chances; goals, assists and xGI are
 *     what separate a £4.5m from a £6.5m.
 *   · DEFENSIVE CONTRIBUTION IS WHY CHEAP MIDFIELDERS RETURN, and it is a
 *     per-90 question rather than a total — a midfielder averaging 12 actions
 *     hits the threshold most weeks; one averaging 11 almost never does.
 *   · A FORWARD HAS NO DEFENSIVE FLOOR. Minutes and xG are the entire case,
 *     which is why rotation is on his set and nobody else's.
 *
 * A METRIC THAT IS STRUCTURALLY NULL FOR A POSITION IS OMITTED, NOT DASHED.
 * xG for a goalkeeper, saves for a forward, clean sheets for a striker — a
 * column of dashes is how you teach a reader to skim past the rows that do
 * matter.
 *
 *
 * NO THRESHOLD COPY ANYWHERE IN HERE, and that is deliberate rather than
 * unfinished. FPL has moved the defensive-contribution thresholds since the
 * category was introduced, so a label reading "2 pts at 10+" is a number that
 * can go stale without anything failing. The metrics show the count and the
 * rate and let the manager apply whatever this season's rule is. See §0.5 of
 * the plan before adding one back.
 */

/**
 * Everything the registry below actually READS.
 *
 * WHY THIS IS NOT `FplPlayerDossier`, WHICH IS WHAT IT USED TO BE. That type
 * requires `player: FplSquadPlayer` — captaincy, the armband multiplier, bench
 * position, live gameweek points — none of which exists on a page with no
 * manager. The FPL panel on /player/[slug] is exactly that page, and it needs
 * this registry: four positions' worth of scoring asymmetries, each metric with
 * its label, its spelled-out tooltip and its precision.
 *
 * The narrowing is safe because it is not a narrowing of behaviour: EVERY
 * reader in this file goes through `d.row`, and not one touches `d.player` or
 * `d.event`. `FplPlayerDossier` satisfies this structurally, so the dossier
 * passes itself unchanged and the panel passes `{ row }`.
 *
 * KEEP IT THIS SMALL. The moment a metric needs the squad row, it belongs in
 * the dossier's own rendering rather than in a registry two surfaces share —
 * otherwise this interface grows back into the type it was extracted from and
 * the panel breaks with it.
 */
export interface FplMetricSource {
  row: FplCandidate;
}

export interface DossierMetric {
  key: string;
  /** Short. The left-hand micro-label. */
  label: string;
  /**
   * Spelled out, for the row's native tooltip. SAYS WHAT IT MEANS, not what
   * it is: "Shots-worth of chances he gets per full match" beats "xG per 90".
   */
  title: string;
  /** What the row READS. Null renders as a dash — see `DASH`. */
  value: (d: FplMetricSource) => number | null;
  /** What the row LOOKS LIKE. Defaults to `value` at `dp` decimal places. */
  render?: (d: FplMetricSource) => ReactNode;
  /** Decimal places for the default render. Ignored when `render` is given. */
  dp?: number;
  /**
   * Lift this metric into the mobile sheet's headline trio, directly under the
   * hero.
   *
   * A FLAG ON THE METRIC RATHER THAN A LIST OF KEYS IN THE SHEET, per the rule
   * at the top of this file: widen the type, never branch on `key` in a
   * renderer. A sheet holding `["form", "points_per_game", "ownership"]` would
   * be a second registry that silently disagrees with this one the first time a
   * metric is renamed.
   *
   * THE ORDER IS THIS FILE'S ORDER, not the sheet's. `dossierHeadline()` walks
   * the spine and collects what is flagged, so the trio reads Form → Pts/Match
   * → Selected because that is the order the spine already states them in.
   * Resist adding a `headlineOrder` number to override it: two orderings for
   * three figures is not worth a field that can contradict itself.
   *
   * KEEP IT TO THREE. They sit in one row on a 390px screen; a fourth wraps,
   * and the point of the trio is that it is readable without reading.
   */
  sheetHeadline?: true;
}

export interface DossierSection {
  key: string;
  label: string;
  /**
   * One sentence on why this block decides anything — and for the position
   * blocks, why it decides anything FOR THIS POSITION. Shown under the
   * heading. Optional, because the spine sections are self-evident.
   */
  blurb?: string;
  metrics: DossierMetric[];
}

/** Default row contents when a metric declares no `render`. */
export function defaultMetricCell(
  metric: DossierMetric,
  dossier: FplMetricSource,
): ReactNode {
  return num(metric.value(dossier), metric.dp ?? 0);
}

// ─── Local renders ──────────────────────────────────────────────────────────

/**
 * A set-piece order as "1st" and nothing else.
 *
 * `penalties_order` is null for most players and 1 for the first-choice taker.
 * Anything past 2nd is noise — third-choice penalties are a curiosity, not a
 * reason to own someone — but it is rendered rather than clamped, because a
 * silently truncated list is worse than a long one.
 */
function ordinal(value: number | null): ReactNode {
  if (value == null) return DASH;
  const suffix =
    value % 10 === 1 && value % 100 !== 11
      ? "st"
      : value % 10 === 2 && value % 100 !== 12
        ? "nd"
        : value % 10 === 3 && value % 100 !== 13
          ? "rd"
          : "th";
  return `${value}${suffix}`;
}

/** A rate as a percentage — for clean-sheet share, not for ownership. */
function percent(value: number | null): ReactNode {
  if (value == null) return DASH;
  return `${(value * 100).toFixed(0)}%`;
}

// ─── The spine: asked of every player, whatever he plays ────────────────────

const AVAILABILITY: DossierSection = {
  key: "availability",
  label: "Availability",
  blurb: "Whether he plays is prior to everything else on this panel.",
  metrics: [
    {
      key: "minutes",
      label: "Minutes",
      title: "Minutes played this season",
      value: (d) => d.row.minutes,
      render: (d) => d.row.minutes.toLocaleString(),
    },
    {
      key: "starts",
      label: "Starts",
      title: "Matches started this season",
      value: (d) => d.row.starts,
    },
    {
      // NOT "minutes per appearance", and the difference is not pedantry: our
      // hoisted columns carry `minutes` and `starts` and NO appearance count,
      // so a per-appearance figure is not computable without inventing the
      // denominator. Per start is honest and answers the same question —
      // whether he lasts the match or comes off on 60.
      key: "minutes_per_start",
      label: "Mins / start",
      title:
        "Average minutes in the matches he started — how often he is taken off",
      value: (d) => ratio(d.row.minutes, d.row.starts),
      dp: 0,
    },
    {
      key: "chance_next",
      label: "Chance next",
      title: "FPL's stated chance of him playing in the next gameweek",
      value: (d) => d.row.chance_next,
      // Null for a fit player, which is the common case — FPL only publishes
      // this alongside a flag. A dash here means "nothing said", not 0%.
      render: (d) =>
        d.row.chance_next == null ? DASH : `${d.row.chance_next}%`,
    },
  ],
};

const RETURNS: DossierSection = {
  key: "returns",
  label: "Returns",
  metrics: [
    {
      key: "total_points",
      label: "Points",
      title: "Total FPL points this season",
      value: (d) => d.row.total_points,
    },
    {
      key: "form",
      label: "Form",
      title: "Average points over the last 30 days",
      value: (d) => d.row.form,
      dp: 1,
      sheetHeadline: true,
    },
    {
      key: "points_per_game",
      label: "Per game",
      title: "Points per game played",
      value: (d) => d.row.points_per_game,
      dp: 1,
      sheetHeadline: true,
    },
    {
      key: "bonus",
      label: "Bonus",
      title: "Bonus points won this season",
      value: (d) => d.row.bonus,
    },
    {
      key: "bps",
      label: "BPS",
      title: "Bonus points system score — the total bonus is awarded from",
      value: (d) => d.row.bps,
    },
  ],
};

const PRICE: DossierSection = {
  key: "price",
  label: "Price",
  blurb: "A falling price is a shrinking budget if you hold him.",
  metrics: [
    {
      key: "price",
      label: "Now",
      title: "His current price",
      value: (d) => d.row.price,
      render: (d) => `£${d.row.price.toFixed(1)}m`,
    },
    {
      key: "cost_change_event",
      label: "This GW",
      title: "Price change during the gameweek being viewed",
      value: (d) => d.row.cost_change_event,
      render: (d) => priceDelta(d.row.cost_change_event),
    },
    {
      key: "cost_change_start",
      label: "Season",
      title: "Price change since the season began",
      value: (d) => d.row.cost_change_start,
      render: (d) => priceDelta(d.row.cost_change_start),
    },
    {
      key: "price_trend",
      label: "Trend",
      title: "His price by gameweek, from the start of the season",
      value: (d) => netMovement(d.row.price_series),
      render: (d) => (
        <FplTrendLine
          points={d.row.price_series}
          kind="price"
          playerName={d.row.web_name}
        />
      ),
    },
  ],
};

const OWNERSHIP: DossierSection = {
  key: "ownership",
  label: "Ownership",
  blurb:
    "What the rest of the game is doing with him — and which way it is moving.",
  metrics: [
    {
      key: "ownership",
      label: "Owned by",
      title: "Selected by, as a percentage of all FPL managers",
      value: (d) => d.row.ownership,
      render: (d) => (d.row.ownership == null ? DASH : `${d.row.ownership.toFixed(1)}%`),
      sheetHeadline: true,
    },
    {
      key: "transfers_in_event",
      label: "In this GW",
      title: "Managers who transferred him in during this gameweek",
      value: (d) => d.row.transfers_in_event,
      render: (d) =>
        d.row.transfers_in_event == null
          ? DASH
          : d.row.transfers_in_event.toLocaleString(),
    },
    {
      key: "transfers_out_event",
      label: "Out this GW",
      title: "Managers who transferred him out during this gameweek",
      value: (d) => d.row.transfers_out_event,
      render: (d) =>
        d.row.transfers_out_event == null
          ? DASH
          : d.row.transfers_out_event.toLocaleString(),
    },
    {
      key: "ownership_trend",
      label: "Trend",
      title: "Managers owning him, by gameweek, from the start of the season",
      value: (d) => netMovement(d.row.ownership_series),
      render: (d) => (
        <FplTrendLine
          points={d.row.ownership_series}
          kind="ownership"
          playerName={d.row.web_name}
        />
      ),
    },
  ],
};

const FIXTURES: DossierSection = {
  key: "fixtures",
  label: "Next five",
  metrics: [
    {
      key: "fixtures",
      label: "Run",
      title:
        "The five gameweeks after this one. Uppercase is home, lowercase away; the wash is FPL's own 1–5 difficulty",
      value: (d) => meanDifficulty(d.row.fixtures),
      render: (d) => (
        <div className="w-[164px]">
          <FplFixturePill fixtures={d.row.fixtures} />
        </div>
      ),
    },
    {
      key: "mean_difficulty",
      label: "Difficulty",
      title:
        "Average FPL difficulty of those five fixtures. Lower is a kinder run",
      value: (d) => meanDifficulty(d.row.fixtures),
      dp: 1,
    },
  ],
};

/** The five sections every position gets, in reading order. */
const SPINE: DossierSection[] = [
  AVAILABILITY,
  RETURNS,
  PRICE,
  OWNERSHIP,
  FIXTURES,
];

// ─── Per-position blocks ────────────────────────────────────────────────────

const GOALKEEPER: DossierSection = {
  key: "goalkeeping",
  label: "Goalkeeping",
  blurb:
    "Two ways to score, and they pull against each other: clean sheets need a good defence, save points need a bad one.",
  metrics: [
    {
      key: "saves",
      label: "Saves",
      title: "Saves made this season — FPL pays 1 point for every 3",
      value: (d) => d.row.saves,
    },
    {
      key: "saves_per_90",
      label: "Saves / 90",
      title:
        "Saves per full match — the clearest read on whether his goal is busy enough to pay",
      value: (d) => perNinety(d.row.saves, d.row.minutes),
      dp: 2,
    },
    {
      key: "clean_sheets",
      label: "Clean sheets",
      title: "Clean sheets kept this season",
      value: (d) => d.row.clean_sheets,
    },
    {
      key: "clean_sheet_rate",
      label: "CS rate",
      title:
        "Share of his starts that ended in a clean sheet. A total flatters whoever has played more",
      value: (d) => ratio(d.row.clean_sheets, d.row.starts),
      render: (d) => percent(ratio(d.row.clean_sheets, d.row.starts)),
    },
    {
      key: "goals_conceded",
      label: "Conceded",
      title: "Goals conceded while on the pitch — FPL deducts 1 for every 2",
      value: (d) => d.row.goals_conceded,
    },
    {
      key: "xgc_per_90",
      label: "xGC / 90",
      title:
        "Expected goals conceded per full match — whether the clean sheets are repeatable or luck",
      value: (d) => perNinety(d.row.expected_goals_conceded, d.row.minutes),
      dp: 2,
    },
    {
      key: "penalties_saved",
      label: "Pens saved",
      title: "Penalties saved this season — 5 points each",
      value: (d) => d.row.penalties_saved,
    },
  ],
};

const DEFENDER: DossierSection = {
  key: "defending",
  label: "Defence and returns",
  blurb:
    "Clean sheets are the floor every starting defender gets. Goals and assists are what separate them.",
  metrics: [
    {
      key: "clean_sheets",
      label: "Clean sheets",
      title: "Clean sheets this season — 4 points each",
      value: (d) => d.row.clean_sheets,
    },
    {
      key: "clean_sheet_rate",
      label: "CS rate",
      title: "Share of his starts that ended in a clean sheet",
      value: (d) => ratio(d.row.clean_sheets, d.row.starts),
      render: (d) => percent(ratio(d.row.clean_sheets, d.row.starts)),
    },
    {
      key: "xgc_per_90",
      label: "xGC / 90",
      title:
        "Expected goals conceded per full match — whether that floor is real or a good run",
      value: (d) => perNinety(d.row.expected_goals_conceded, d.row.minutes),
      dp: 2,
    },
    {
      key: "goals_conceded",
      label: "Conceded",
      title: "Goals conceded while on the pitch — 1 point off for every 2",
      value: (d) => d.row.goals_conceded,
    },
    {
      key: "defensive_contribution",
      label: "Def. actions",
      title:
        "Tackles, interceptions, blocks and clearances — FPL's defensive contribution category",
      value: (d) => d.row.defensive_contribution,
    },
    {
      key: "defensive_contribution_per_90",
      label: "Def. / 90",
      title:
        "Defensive actions per full match — the rate is what decides whether he hits the bonus in a given week",
      value: (d) => perNinety(d.row.defensive_contribution, d.row.minutes),
      dp: 1,
    },
    {
      key: "goals",
      label: "Goals",
      title: "Goals scored — 6 points each from defence",
      value: (d) => d.row.goals,
    },
    {
      key: "assists",
      label: "Assists",
      title: "Assists this season",
      value: (d) => d.row.assists,
    },
    {
      key: "expected_goal_involvements",
      label: "xGI",
      title:
        "Expected goal involvements — whether those attacking returns look repeatable",
      value: (d) => d.row.expected_goal_involvements,
      dp: 2,
    },
    {
      key: "corners_order",
      label: "Corners",
      title: "His place in the corner-taking order. A dash means he is not on them",
      value: (d) => d.row.corners_order,
      render: (d) => ordinal(d.row.corners_order),
    },
    {
      key: "freekicks_order",
      label: "Free kicks",
      title: "His place in the free-kick order",
      value: (d) => d.row.freekicks_order,
      render: (d) => ordinal(d.row.freekicks_order),
    },
  ],
};

const MIDFIELDER: DossierSection = {
  key: "midfield",
  label: "Returns and floor",
  blurb:
    "Attacking returns are the case. Defensive actions are why a cheap midfielder scores in a week he does nothing going forward.",
  metrics: [
    {
      key: "goals",
      label: "Goals",
      title: "Goals scored — 5 points each from midfield",
      value: (d) => d.row.goals,
    },
    {
      key: "assists",
      label: "Assists",
      title: "Assists this season",
      value: (d) => d.row.assists,
    },
    {
      key: "expected_goals",
      label: "xG",
      title: "Expected goals — the quality of chances he gets himself",
      value: (d) => d.row.expected_goals,
      dp: 2,
    },
    {
      key: "expected_assists",
      label: "xA",
      title: "Expected assists — the quality of chances he creates",
      value: (d) => d.row.expected_assists,
      dp: 2,
    },
    {
      key: "expected_goal_involvements",
      label: "xGI",
      title: "Expected goal involvements — xG and xA together",
      value: (d) => d.row.expected_goal_involvements,
      dp: 2,
    },
    {
      key: "xgi_per_90",
      label: "xGI / 90",
      title:
        "Expected involvements per full match — the figure that compares a rotated player against an ever-present",
      value: (d) => perNinety(d.row.expected_goal_involvements, d.row.minutes),
      dp: 2,
    },
    {
      key: "defensive_contribution",
      label: "Def. actions",
      title:
        "Tackles, interceptions, blocks, clearances and recoveries — FPL's defensive contribution category",
      value: (d) => d.row.defensive_contribution,
    },
    {
      key: "defensive_contribution_per_90",
      label: "Def. / 90",
      title:
        "Defensive actions per full match — the rate, not the total, is what returns week to week",
      value: (d) => perNinety(d.row.defensive_contribution, d.row.minutes),
      dp: 1,
    },
    {
      key: "creativity",
      label: "Creativity",
      title: "FPL's creativity score — chance creation",
      value: (d) => d.row.creativity,
      dp: 1,
    },
    {
      key: "threat",
      label: "Threat",
      title: "FPL's threat score — his own goal-scoring danger",
      value: (d) => d.row.threat,
      dp: 1,
    },
    {
      // LAST, because it is a composite of the three above it. A summary shown
      // before its own evidence invites the reader to stop there.
      key: "ict_index",
      label: "ICT index",
      title: "Influence, creativity and threat combined",
      value: (d) => d.row.ict_index,
      dp: 1,
    },
    {
      // Worth exactly 1 point from midfield, so it is here and it is last but
      // one. Never given the weight it carries on the defender's block.
      key: "clean_sheets",
      label: "Clean sheets",
      title: "Clean sheets — worth 1 point each from midfield",
      value: (d) => d.row.clean_sheets,
    },
    {
      key: "penalties_order",
      label: "Penalties",
      title:
        "His place in the penalty order. Often the entire reason to own a mid-price midfielder",
      value: (d) => d.row.penalties_order,
      render: (d) => ordinal(d.row.penalties_order),
    },
    {
      key: "corners_order",
      label: "Corners",
      title: "His place in the corner-taking order",
      value: (d) => d.row.corners_order,
      render: (d) => ordinal(d.row.corners_order),
    },
  ],
};

const FORWARD: DossierSection = {
  key: "attack",
  label: "Attack",
  blurb:
    "No clean sheets, no defensive floor. Minutes and chance quality are the whole argument.",
  metrics: [
    {
      key: "goals",
      label: "Goals",
      title: "Goals scored — 4 points each from attack",
      value: (d) => d.row.goals,
    },
    {
      key: "assists",
      label: "Assists",
      title: "Assists this season",
      value: (d) => d.row.assists,
    },
    {
      key: "expected_goals",
      label: "xG",
      title: "Expected goals — the quality of the chances he is getting",
      value: (d) => d.row.expected_goals,
      dp: 2,
    },
    {
      key: "xg_per_90",
      label: "xG / 90",
      title:
        "Expected goals per full match — the figure a striker lives or dies on",
      value: (d) => perNinety(d.row.expected_goals, d.row.minutes),
      dp: 2,
    },
    {
      key: "expected_assists",
      label: "xA",
      title: "Expected assists — a deeper forward does his damage here",
      value: (d) => d.row.expected_assists,
      dp: 2,
    },
    {
      key: "xgi_per_90",
      label: "xGI / 90",
      title: "Expected goals and assists per full match, together",
      value: (d) => perNinety(d.row.expected_goal_involvements, d.row.minutes),
      dp: 2,
    },
    {
      key: "threat",
      label: "Threat",
      title:
        "FPL's threat score — volume of danger, which holds up when the finishing is cold",
      value: (d) => d.row.threat,
      dp: 1,
    },
    {
      key: "penalties_order",
      label: "Penalties",
      title:
        "His place in the penalty order. A taker is a different asset at the same price",
      value: (d) => d.row.penalties_order,
      render: (d) => ordinal(d.row.penalties_order),
    },
    {
      // Real for forwards under the current rules, but last and unemphasised:
      // nobody buys a striker for his recoveries.
      key: "defensive_contribution",
      label: "Def. actions",
      title: "Defensive actions — FPL's defensive contribution category",
      value: (d) => d.row.defensive_contribution,
    },
    {
      // THE RATE IS ALL A FORWARD GETS, and the hit count is deliberately not
      // here. No forward in the game has ever cleared the 12-action bar — 0 of
      // 302 matches on record, the best single match being 8 — so a "cleared it
      // in N" figure would read 0 on every striker page in the game. The rate at
      // least separates a pressing forward from a static one.
      key: "defensive_contribution_per_90",
      label: "Def. / 90",
      title:
        "Defensive actions per full match — the only defensive figure that separates one forward from another",
      value: (d) => perNinety(d.row.defensive_contribution, d.row.minutes),
      dp: 1,
    },
  ],
};

const POSITION_BLOCK: Record<string, DossierSection> = {
  GKP: GOALKEEPER,
  DEF: DEFENDER,
  MID: MIDFIELDER,
  FWD: FORWARD,
};

/**
 * What one player's panel is made of: the spine, and his position's block.
 *
 * THE TWO ARE RETURNED SEPARATELY RATHER THAN CONCATENATED, and that is the
 * whole reason this replaced `dossierSections`. They are no longer drawn the
 * same way — the spine is a grid of short label/value columns, the position
 * block is a grid of slot cards — so a caller that receives one flat array has
 * to know that the last element is special and slice it back apart. Handing
 * back the shape the panel actually renders keeps that knowledge here.
 *
 * THE POSITION BLOCK STILL GOES LAST. The spine answers "is he playing, is he
 * scoring, what is he costing me, what is everyone else doing" — the questions
 * that decide most transfers outright. The position block is the specialist
 * read for when those did not settle it.
 *
 * An unrecognised position yields a null block rather than throwing. It should
 * be unreachable — `loadFplPlayerDossier` rejects a player with no position as
 * `unknown_player` before this is called — but a panel that renders the spine
 * and stops is a better failure than one that renders a stack trace.
 */
export interface DossierLayout {
  spine: DossierSection[];
  block: DossierSection | null;
}

export function dossierLayout(position: string): DossierLayout {
  return { spine: SPINE, block: POSITION_BLOCK[position] ?? null };
}

/**
 * The three figures the mobile sheet puts under the hero.
 *
 * Derived from the spine rather than listed here — see `sheetHeadline` on
 * `DossierMetric`. Walking the registry means a renamed or removed metric
 * changes the trio automatically instead of leaving the sheet rendering a
 * metric that no longer exists.
 *
 * THE SPINE ONLY, NOT THE POSITION BLOCKS. The trio has to mean the same thing
 * for a keeper and a striker, because it is the first thing read and there is
 * no heading above it saying which position's terms it is in. Everything
 * position-specific is further down, under a block that names itself.
 */
export function dossierHeadline(): DossierMetric[] {
  return SPINE.flatMap((section) =>
    section.metrics.filter((metric) => metric.sheetHeadline),
  );
}
