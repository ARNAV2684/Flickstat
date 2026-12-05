import type {
  FplAffordableReplacements,
  FplStretchReplacements,
} from "@/lib/queries/fpl-team";
import type { StretchStep } from "@/lib/utils/fpl-replacements";

/**
 * The contract for `GET /api/fantasy/player-replace`, and the browser's side
 * of it.
 *
 * HERE, BESIDE THE COMPONENTS, AND NOT UNDER `lib/fpl/`. That package is the
 * server-only FPL client — its `client.ts` throws if it finds itself in a
 * browser — and this file exists to be imported from one. The query module is
 * reached by `import type` only, so nothing server-side follows it into the
 * bundle.
 *
 * ONE ENDPOINT, TWO BANDS, and the split is the whole design:
 *
 *   band=affordable          every candidate at or under the budget, plus the
 *                            baseline row and the header numbers
 *   band=stretch&st=0.1|0.2|0.5
 *                            one rung of the reach ladder
 *
 * The affordable band does not depend on `st`, so a reach-toggle click asks
 * for ONE rung and leaves the band above it alone. Each response is the whole
 * band; sorting and "show more" happen in the table, in memory.
 */

/** The outcomes every band shares besides success. */
export type PlayerReplaceFailure =
  /** Not one of the fifteen, or a stale id from another gameweek's squad. */
  | { state: "none" }
  /** In the squad, but our nightly ingest has never met him. */
  | { state: "unknown_player" }
  /** The squad could not be read, or the request never landed. */
  | { state: "unavailable" }
  /** No session — the route answers 401 rather than redirecting. */
  | { state: "signed_out" };

export type AffordableResult =
  | { state: "ok"; data: FplAffordableReplacements }
  | PlayerReplaceFailure;

export type StretchResult =
  | { state: "ok"; data: FplStretchReplacements }
  | PlayerReplaceFailure;

export const PLAYER_REPLACE_PATH = "/api/fantasy/player-replace";

function query(params: Record<string, string | number | null>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null) qs.set(key, String(value));
  }
  return `${PLAYER_REPLACE_PATH}?${qs.toString()}`;
}

/**
 * Fetch and parse, folding every transport failure into `unavailable`.
 *
 * THE BODY IS TRUSTED OVER THE STATUS when it parses. The route sends its
 * `state` on every response, 503 included, so the status only matters when the
 * body is not ours — a proxy's HTML error page, a 429 from the rate limit.
 * An `AbortError` is re-thrown so the caller can tell "superseded" from
 * "failed"; only the latter belongs on screen.
 */
async function getJson<T extends { state: string }>(
  url: string,
  signal: AbortSignal,
): Promise<T | PlayerReplaceFailure> {
  let response: Response;
  try {
    response = await fetch(url, {
      signal,
      // Per-user and uncacheable; the section keeps its own in-memory copy.
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return { state: "unavailable" };
  }

  if (response.status === 401) return { state: "signed_out" };

  try {
    const body = (await response.json()) as T | PlayerReplaceFailure;
    if (body && typeof body.state === "string") return body;
  } catch {
    // Not JSON — fall through.
  }
  return { state: "unavailable" };
}

export function fetchAffordable(
  elementId: number,
  gameweek: number | null,
  signal: AbortSignal,
): Promise<AffordableResult> {
  return getJson<AffordableResult>(
    query({ el: elementId, gw: gameweek, band: "affordable" }),
    signal,
  );
}

export function fetchStretch(
  elementId: number,
  gameweek: number | null,
  step: StretchStep,
  signal: AbortSignal,
): Promise<StretchResult> {
  return getJson<StretchResult>(
    query({ el: elementId, gw: gameweek, band: "stretch", st: step }),
    signal,
  );
}
