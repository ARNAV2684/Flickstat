/**
 * The replacement finder's URL contract, and the stretch ladder.
 *
 * PURE ON PURPOSE — no `next/cache`, no supabase, no React. Both the server
 * components that build these links and the one client component that does
 * import from here, and a query module pulled into a client bundle is a build
 * error, not a slow page.
 *
 * THREE PARAMS ON ONE ROUTE, WHICH IS WHY THIS EXISTS AT ALL.
 *
 * `/fantasy/team` now carries `gw` (which gameweek), `sel` (which player is
 * selected) and `st` (the stretch step). Four components build links into it,
 * and four hand-rolled `URLSearchParams` blocks is exactly how one of them ends
 * up dropping `gw` and silently throwing the reader back to the current week.
 * One builder, and every caller states only what it is changing.
 */

/** Money is £m throughout, matching `FplPlayer.price`. */
export const STRETCH_STEPS = [0.1, 0.2, 0.5] as const;

export type StretchStep = (typeof STRETCH_STEPS)[number];

/**
 * The middle rung, and the one the feature was specified around.
 *
 * It is also the band a selling-price shortfall lands in — see §0.1 of
 * FPL_REPLACEMENT_SUGGESTIONS_PLAN.md. We can only estimate the outgoing
 * player's sale value from his CURRENT price, which over-estimates for anyone
 * who has risen, and 0.2 covers the realistic gap.
 */
export const DEFAULT_STRETCH: StretchStep = 0.2;

/**
 * `?st=0.5` → 0.5. Anything else → the default.
 *
 * FLOAT COMPARISON IS AVOIDED BY COMPARING TENTHS AS INTEGERS. `0.1 + 0.2` is
 * famously not `0.3` in IEEE 754, and `Number("0.1") === 0.1` happens to hold
 * — but the moment this is compared against an arithmetic result rather than a
 * parse, it stops holding. Rounding to tenths first makes the comparison exact
 * and cannot be broken by a later caller.
 */
export function parseStretchStep(raw: string | undefined): StretchStep {
  if (raw === undefined) return DEFAULT_STRETCH;
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed)) return DEFAULT_STRETCH;
  const tenths = Math.round(parsed * 10);
  return (
    STRETCH_STEPS.find((s) => Math.round(s * 10) === tenths) ?? DEFAULT_STRETCH
  );
}

/** The three params the route understands. `null` clears one. */
export interface FplTeamParams {
  gw?: number | null;
  sel?: number | null;
  st?: number | null;
}

/**
 * Build a `/fantasy/team` URL, carrying forward everything not named.
 *
 * `current` is what the page was rendered with; `changes` is the delta. A
 * `null` in `changes` removes the param, which is how deselection works — and
 * why the signature takes `number | null` rather than `number | undefined`:
 * undefined has to mean "leave it alone" for the carry-forward to work at all.
 *
 * The default value is omitted rather than written. `?st=0.2` is the same page
 * as no `st` at all, and a URL that states its defaults is one a reader cannot
 * tell from a URL that means them.
 */
export function fplTeamHref(
  current: FplTeamParams,
  changes: FplTeamParams = {},
): string {
  const merged: FplTeamParams = {
    gw: changes.gw !== undefined ? changes.gw : current.gw,
    sel: changes.sel !== undefined ? changes.sel : current.sel,
    st: changes.st !== undefined ? changes.st : current.st,
  };

  const params = new URLSearchParams();
  if (merged.gw != null) params.set("gw", String(merged.gw));
  if (merged.sel != null) params.set("sel", String(merged.sel));
  if (merged.st != null && merged.st !== DEFAULT_STRETCH) {
    params.set("st", String(merged.st));
  }

  const qs = params.toString();
  return qs ? `/fantasy/team?${qs}` : "/fantasy/team";
}

/**
 * The link that selects a player — or deselects him if he is already selected.
 *
 * Toggling lives here rather than at the call site because "clicking the
 * selected player clears the selection" is a property of the URL contract, and
 * a card that had to work out whether it was the selected one before choosing
 * an href would need to know about the other fourteen.
 */
export function fplSelectHref(
  current: FplTeamParams,
  elementId: number,
): string {
  const isSelected = current.sel === elementId;
  return fplTeamHref(current, { sel: isSelected ? null : elementId });
}
