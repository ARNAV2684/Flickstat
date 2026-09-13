"use server";

import { getProfile } from "@/lib/auth/dal";
import {
  findFplSquadPlayer,
  getFplPlayerDossier,
  getFplSquad,
  type FplPlayerDossier,
} from "@/lib/queries/fpl-team";

/**
 * The "About the player" panel's data, fetched for a selection in React state.
 *
 * WHY AN ACTION AND NOT A SERVER COMPONENT — the same reason
 * `loadFplReplacements` is one, and it is worth restating rather than
 * cross-referencing, because the reason is load-bearing.
 *
 * Which of your fifteen is selected lives in `FplSelectionProvider`, not in the
 * URL. `?sel=` used to carry it and made the selection part of every link
 * anyone copied: manager A picks Haaland, sends the URL to manager B, and B's
 * page opens with Haaland ringed on a pitch B never clicked. Two managers can
 * own the same player, so the id is perfectly valid in B's squad — it just
 * isn't B's choice. So no server component can know the selection, and the
 * panel reaches the server through here instead.
 *
 * THE MANAGER ID IS READ HERE, NEVER ACCEPTED FROM THE CALLER. A Server Action
 * is its own public endpoint — everything in the arguments is
 * attacker-supplied. `getProfile()` re-derives the id from the session on every
 * call, so the worst a forged request achieves is asking about its OWN squad
 * with a junk element id, which falls out as `none` below. `elementId` is the
 * only thing the caller chooses, and it is checked against the fifteen.
 *
 * WHY A SEPARATE FILE FROM `fpl-replacements.ts`. Every export of a
 * `"use server"` module is a public endpoint, so the two are separate surfaces
 * whatever file they live in. Keeping them apart also keeps the diff on that
 * file at zero — its docblocks are the reference for this security argument,
 * and they should not be edited to add an unrelated export.
 *
 * IT IS CHEAPER THAN IT LOOKS. `getFplSquad` is re-run rather than threaded
 * through, but every FPL call underneath it is behind `"use cache"` keyed on
 * (manager, gameweek) and the page warmed all of them before anyone could
 * click. What actually re-runs is the fifteen-item merge, plus one RPC read
 * that is itself cached at `max`.
 */
export type FplPlayerDossierResult =
  /** A dossier to draw. */
  | { state: "ok"; dossier: FplPlayerDossier }
  /**
   * Nothing to say: no manager linked, not one of the fifteen, or a stale id
   * left over from a gameweek whose squad was different. The panel renders
   * nothing at all — the same treatment a junk id has always got.
   */
  | { state: "none" }
  /**
   * In the squad, but our nightly ingest has never met him — a pick FPL
   * created more recently than our last import (`placeholderFor`). He has no
   * position and no price, so there is no dossier to build. Said in words
   * rather than with silence: the reader can see him on the pitch, so an empty
   * panel would read as a failure.
   */
  | { state: "unknown_player" }
  /** FPL didn't answer, so the squad could not be read. */
  | { state: "unavailable" };

export async function loadFplPlayerDossier({
  elementId,
  gameweek,
}: {
  elementId: number;
  /** The `gw` the page is showing, or null for the current one. */
  gameweek: number | null;
}): Promise<FplPlayerDossierResult> {
  if (!Number.isFinite(elementId)) return { state: "none" };

  const profile = await getProfile();
  const managerId = profile?.fpl_manager_id ?? null;
  if (!managerId) return { state: "none" };

  const result = await getFplSquad(
    managerId,
    gameweek !== null && Number.isFinite(gameweek) ? gameweek : undefined,
  );

  // Every non-`ok` squad state is already rendered by the page around this
  // panel — there is no pitch to have clicked a card on otherwise. Repeating
  // it in the side column would say the same thing twice.
  if (result.state !== "ok") {
    return result.state === "unavailable"
      ? { state: "unavailable" }
      : { state: "none" };
  }

  const { squad } = result;

  // CHECKED HERE, BEFORE THE QUERY, so the two null cases can be told apart.
  // `getFplPlayerDossier` returns null for "not in the fifteen" AND for "no
  // candidate row", and only the second of those deserves a sentence. Looking
  // him up first is what makes that distinction available — it is a scan of
  // fifteen items already in memory, not a fetch.
  const player = findFplSquadPlayer(squad, elementId);
  if (!player) return { state: "none" };
  if (!player.isKnown) return { state: "unknown_player" };

  const dossier = await getFplPlayerDossier(squad, elementId);

  // He is known and in the squad, so the only way here is the candidate RPC
  // having no row for him — the ingest lost him between the squad read and
  // this one. Same sentence as a placeholder pick: we don't hold him yet.
  return dossier ? { state: "ok", dossier } : { state: "unknown_player" };
}
