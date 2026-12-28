/**
 * The replacement finder's URL contract, and the stretch ladder.
 *
 * PURE ON PURPOSE — no `next/cache`, no supabase, no React. Both the server
 * components that build these links and the one client component that does
 * import from here, and a query module pulled into a client bundle is a build
 * error, not a slow page.
 *
 * TWO PARAMS ON ONE ROUTE, WHICH IS WHY THIS EXISTS AT ALL.
 *
 * `/fantasy/team` carries `gw` (which gameweek) and `st` (the stretch step).
 * Two components build links into it, and two hand-rolled `URLSearchParams`
 * blocks is exactly how one of them ends up dropping `gw` and silently
 * throwing the reader back to the current week. One builder, and every caller
 * states only what it is changing.
 *
 * THERE USED TO BE A THIRD, `sel`, AND ITS ABSENCE IS DELIBERATE. It carried
 * which of the fifteen was selected, which made the selection part of every
 * link anyone copied: two managers can own the same player, so a URL shared
 * from one team opened on the other with a player already ringed that they
 * never clicked. `gw` and `st` describe the VIEW and are the same question
 * whoever asks, so they stay. The selection is per-person and now lives in
 * `FplSelectionProvider`. Do not add it back.
 */

/** Money is £m throughout, matching `FplPlayer.price`. */
export const STRETCH_STEPS = [0.1, 0.2, 0.5] as const;

export type StretchStep = (typeof STRETCH_STEPS)[number];

/** How far past the budget the list looks. 0 is "only players in budget". */
export type Reach = 0 | StretchStep;

/** What the list opens on: players in budget, until the reader asks for more. */
export const DEFAULT_REACH: Reach = 0;

/**
 * The rung the API's stretch band falls back to when a request names none.
 * NOT what the list opens on; that is `DEFAULT_REACH`. A stretch request has
 * to have a rung, so this one cannot be 0.
 *
 * It is also the band a selling-price shortfall lands in — see §0.1 of
 * FPL_REPLACEMENT_SUGGESTIONS_PLAN.md. We can only estimate the outgoing
 * player's sale value from his CURRENT price, which over-estimates for anyone
 * who has risen, and 0.2 covers the realistic gap.
 */
export const DEFAULT_STRETCH: StretchStep = 0.2;

/**
 * `"0.5"` → 0.5. Anything that is not a rung → undefined.
 *
 * FLOAT COMPARISON IS AVOIDED BY COMPARING TENTHS AS INTEGERS. `0.1 + 0.2` is
 * famously not `0.3` in IEEE 754, and `Number("0.1") === 0.1` happens to hold
 * — but the moment this is compared against an arithmetic result rather than a
 * parse, it stops holding. Rounding to tenths first makes the comparison exact
 * and cannot be broken by a later caller.
 */
function findStep(raw: string | null | undefined): StretchStep | undefined {
  if (raw == null) return undefined;
  const tenths = Math.round(Number.parseFloat(raw) * 10);
  return STRETCH_STEPS.find((s) => Math.round(s * 10) === tenths);
}

/** The page's `?st=`. Absent or not a rung → `DEFAULT_REACH`. */
export function parseReach(raw: string | null | undefined): Reach {
  return findStep(raw) ?? DEFAULT_REACH;
}

/** The API's `st`, for a stretch request. Not a rung → `DEFAULT_STRETCH`. */
export function parseStretchStep(raw: string | null | undefined): StretchStep {
  return findStep(raw) ?? DEFAULT_STRETCH;
}

/**
 * How many candidate rows the list shows at first, and how many more each
 * "show more" click reveals.
 *
 * A DISPLAY LIMIT, NOT A REQUEST SIZE. `/api/fantasy/player-replace` returns
 * the whole band in one response; this only decides how much of it is drawn,
 * so revealing the next batch is a re-render rather than a request.
 */
export const REPLACEMENT_BATCH_SIZE = 25;

/** Which of the two price bands a request is asking about. */
export type ReplacementBand = "affordable" | "stretch";

export type ReplacementSortDirection = "asc" | "desc";

/**
 * A sort, as the list holds it.
 *
 * `key` IS UNVALIDATED HERE ON PURPOSE. The closed set is `FPL_STATS`
 * (`components/fantasy/replacements/stats.ts`), which builds the sort menu and
 * supplies the `value` the list sorts with; a key it does not know falls back
 * to the default. A second copy in this file would be the one that goes stale.
 */
export interface ReplacementSort {
  key: string;
  direction: ReplacementSortDirection;
}

/** Total points, best first — the order the rows arrive in from the RPC. */
export const DEFAULT_REPLACEMENT_SORT: ReplacementSort = {
  key: "total_points",
  direction: "desc",
};

/** The two params the route understands. `null` clears one. */
export interface FplTeamParams {
  gw?: number | null;
  st?: number | null;
}

/**
 * Build a `/fantasy/team` URL, carrying forward everything not named.
 *
 * `current` is what the page was rendered with; `changes` is the delta. A
 * `null` in `changes` removes the param, and that is why the signature takes
 * `number | null` rather than `number | undefined`: undefined has to mean
 * "leave it alone" for the carry-forward to work at all.
 *
 * The default value is omitted rather than written. `?st=0` is the same page
 * as no `st` at all, and a URL that states its defaults is one a reader cannot
 * tell from a URL that means them.
 */
export function fplTeamHref(
  current: FplTeamParams,
  changes: FplTeamParams = {},
): string {
  const merged: FplTeamParams = {
    gw: changes.gw !== undefined ? changes.gw : current.gw,
    st: changes.st !== undefined ? changes.st : current.st,
  };

  const params = new URLSearchParams();
  if (merged.gw != null) params.set("gw", String(merged.gw));
  if (merged.st != null && merged.st !== DEFAULT_REACH) {
    params.set("st", String(merged.st));
  }

  const qs = params.toString();
  return qs ? `/fantasy/team?${qs}` : "/fantasy/team";
}

/** `?gw=` as a positive integer, or null for "the current gameweek". */
export function parseGameweek(raw: string | null): number | null {
  if (raw === null) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
