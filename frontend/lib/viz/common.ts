/* Shared by every card the viz API serves. See docs/VIZ_API_MCP_PLAN.md. */

export type VizResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; param?: string; allowed?: readonly string[] };

/** A value the card does not offer. The message lists what it does offer,
 *  which is what lets an AI client correct itself on the next call. */
export function bad(param: string, value: string, allowed: readonly string[]): VizResult<never> {
  const shown = allowed.length > 40 ? [...allowed.slice(0, 40), `... ${allowed.length - 40} more`] : allowed;
  return {
    ok: false,
    status: 400,
    error: `"${value}" is not a valid ${param}. Allowed: ${shown.join(", ")}`,
    param,
    allowed,
  };
}

/** The site's match URL slug (`/match/<slug>`), the same expression
 *  get_match_by_slug parses: lower-case, spaces to hyphens. */
export function matchSlug(home: string, away: string, date: string): string {
  const s = (n: string) => n.toLowerCase().replace(/ /g, "-");
  return `${s(home)}-vs-${s(away)}-${date}`;
}

export const SITE_ORIGIN = "https://www.flickstat.com";
export const API_ORIGIN = "https://api.flickstat.com";

/** Image sizes, as CSS viewport width x device pixel ratio. `wide` lays the
 *  card out as the desktop site does; `portrait` as a phone does (the card
 *  stacks), at 1080 px wide for X and Instagram. */
export const RENDER_SIZES = {
  wide: { width: 1200, dpr: 2, minHeight: 0 },
  portrait: { width: 540, dpr: 2, minHeight: 675 },
} as const;
export type RenderSize = keyof typeof RENDER_SIZES;

/** Bump when a card's design changes, so cached images re-render. */
export const RENDER_VERSION = "1";

/** A JSON response that says it is UTF-8. Response.json() sends a bare
 *  `application/json`, and some clients (Windows PowerShell 5.1) then read
 *  the body as Latin-1: "Atlético" comes out "AtlÃ©tico". */
export function apiJson(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { ...init, headers });
}

/** "Arsenal's", "Wolverhampton Wanderers'", "Lamine Yamal's". */
export const poss = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
