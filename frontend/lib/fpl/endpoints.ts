/**
 * Fantasy Premier League — endpoints.
 *
 * Every FPL URL the frontend knows about, and nothing else. No HTTP, no
 * parsing, no logic: one function per endpoint, each returning a URL string.
 *
 * Why a whole module for string building: a provider that renames a path costs
 * one line here rather than a grep across the services. It also means a service
 * file never contains a literal path, so reading one tells you WHAT it fetches
 * without you having to work out where from.
 *
 * This mirrors `backend/fantasy/api/endpoints.py`, which serves the Python
 * pipeline. The duplication is deliberate and small: the two runtimes cannot
 * share a module, and the alternative — a Next route proxying to Python — adds
 * a network hop and a deploy dependency to read a public JSON API.
 */

/**
 * The public API root. Overridable so a mirror or proxy can be swapped in
 * without a code change, which matters here because it is a single
 * undocumented origin with no fallback.
 *
 * `||`, NOT `??`, and deliberately not `process.env.X ?? DEFAULT`. An
 * undefined CI/hosting variable arrives as the EMPTY STRING rather than
 * `undefined`, so the key is present and a nullish default never fires. That
 * exact bug collapsed the ingest pipeline's base URL to `"/"` and killed the
 * job on `unknown url type: '/bootstrap-static/'` — it passed locally and
 * broke on the first real run. `backend/config/settings.py` carries the same
 * note for the same reason.
 *
 * Named FPL_BASE_URL to match `backend/.env.example` and the ingest pipeline.
 * (`PL_BASE_URL` is the Python fantasy package's separate, no-default variable;
 * do not cross the two.) It is OPTIONAL — the default is the real public URL,
 * so nothing breaks when it is unset.
 */
const DEFAULT_BASE_URL = "https://fantasy.premierleague.com/api/";

function baseUrl(): string {
  const raw = process.env.FPL_BASE_URL || DEFAULT_BASE_URL;
  // Tolerate a trailing slash on the configured value; the paths below keep
  // their own, because FPL redirects when one is missing.
  return `${raw.replace(/\/+$/, "")}/`;
}

function url(path: string): string {
  return `${baseUrl()}${path.replace(/^\/+/, "")}`;
}

// ─── Static / global ────────────────────────────────────────────────────────

/**
 * Players, teams, gameweeks, chips, positions and game settings — one payload,
 * ~1.7 MB. The backbone: element ids returned by picks only mean something once
 * resolved against this (or, for us, against `raw_fpl_elements`).
 */
export function bootstrapUrl(): string {
  return url("bootstrap-static/");
}

/** All fixtures, or one gameweek's when `gameweek` is given. */
export function fixturesUrl(gameweek?: number): string {
  return gameweek ? url(`fixtures/?event=${gameweek}`) : url("fixtures/");
}

/** Live per-element stats and points for a gameweek. Phase 7. */
export function liveGameweekUrl(gameweek: number): string {
  return url(`event/${gameweek}/live/`);
}

// ─── Manager ("entry") ──────────────────────────────────────────────────────
// FPL calls a manager an "entry" in its URLs. Its vocabulary stays in the path
// and ours in the function name, which is the point of having this layer.

/** A manager's profile: team name, overall rank, points, leagues. */
export function managerUrl(managerId: number): string {
  return url(`entry/${managerId}/`);
}

/**
 * Gameweek-by-gameweek history for this season, past seasons, and the chips
 * played with the gameweek each was played in.
 */
export function managerHistoryUrl(managerId: number): string {
  return url(`entry/${managerId}/history/`);
}

/**
 * The fifteen players picked for a gameweek, with captain and bench order.
 *
 * Readable only once the gameweek's deadline has passed — before it, FPL
 * returns 404 rather than an empty squad. That is a timing fact, not an error,
 * and `FplApiError.isNotFound` is what lets a caller tell the difference.
 */
export function managerPicksUrl(managerId: number, gameweek: number): string {
  return url(`entry/${managerId}/event/${gameweek}/picks/`);
}

/**
 * Every transfer the manager has made this season, newest first.
 *
 * THE WHOLE SEASON IN ONE CALL, AND THERE IS NO PER-GAMEWEEK VARIANT WORTH
 * USING. `transfers-latest/` exists and is scoped to one gameweek, but it
 * requires a session cookie — which nothing in this package asks a user for —
 * and it only ever serves the most recent week, so it could not answer "what
 * did I do in GW2" anyway. Callers filter this list on `event` instead.
 *
 * NOT THE SAME QUESTION AS `picks`. A gameweek's picks say who is in the squad;
 * they do not say who left to make room. `entry_history.event_transfers` gives
 * the COUNT and `event_transfers_cost` the points hit, but neither carries an
 * element id — the identities exist only here.
 */
export function managerTransfersUrl(managerId: number): string {
  return url(`entry/${managerId}/transfers/`);
}
