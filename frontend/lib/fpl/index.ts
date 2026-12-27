/**
 * Fantasy Premier League live API — the single import surface.
 *
 *     import { getPicksOrNull, getCurrentGameweek } from "@/lib/fpl";
 *
 * Every service function in use is re-exported here so callers import from one
 * place and never reach into `lib/fpl/services/*` directly. That keeps the file
 * layout under `services/` ours to rearrange: splitting a service in two is a
 * change to this file, not to every call site. (`backend/fantasy/services/
 * master.py` plays the same role for the Python pipeline.)
 *
 * THIS FILE HOLDS NO LOGIC. If you are writing a function body here, it belongs
 * in a service module. Adding a service is three steps: the new file in
 * `services/`, its URL in `endpoints.ts`, and its public functions re-exported
 * below.
 *
 *
 * WHAT THIS IS, AND WHAT IT IS NOT
 *
 * This reads the LIVE FPL API for things that are per-manager and cannot be
 * pre-ingested: a squad, a manager's history, which gameweek is running.
 *
 * It is NOT the way to read FPL data we already hold. Prices, ownership,
 * injuries, fixture difficulty, photos and canonical identity all live in our
 * own tables, refreshed nightly, and are read through the `get_fpl_*` RPCs via
 * `lib/queries/fpl.ts`. Fetching those from here instead would be slower, would
 * miss the identity bridge onto `lens_player_id`, and would put a hard runtime
 * dependency on a third-party origin in the middle of a page render.
 *
 * Rule of thumb: if the answer is the same for every user, it belongs in
 * `lib/queries/fpl.ts`. If it is about one manager, it belongs here.
 *
 *
 * SERVER ONLY. The FPL API sends no CORS headers — see `client.ts`.
 */

export { FplApiError, getJson, type FplRequestOptions } from "./client";

export * from "./types";

export {
  bootstrapUrl,
  fixturesUrl,
  liveGameweekUrl,
  managerHistoryUrl,
  managerPicksUrl,
  managerTransfersUrl,
  managerUrl,
} from "./endpoints";

export {
  getBootstrap,
  getChipDefinitions,
  getCurrentGameweek,
  getEvents,
  pickCurrentEvent,
} from "./services/events";

export {
  getLiveGameweek,
  livePoints,
  scoreElements,
  type FplLivePlayerPoints,
} from "./services/live";

export {
  getEntry,
  getEntryHistory,
  getEntryTransfers,
  valueDelta,
} from "./services/manager";

export {
  bench,
  captain,
  formation,
  getPicks,
  getPicksOrNull,
  startingEleven,
} from "./services/picks";

export { getPricePredictions } from "./services/prices";
