import { NextResponse, type NextRequest } from "next/server";
import type {
  AffordableResult,
  PlayerReplaceFailure,
  StretchResult,
} from "@/components/fantasy/replacements/player-replace-api";
import { getProfile } from "@/lib/auth/dal";
import {
  findFplSquadPlayer,
  getFplAffordableReplacements,
  getFplSquad,
  getFplStretchReplacements,
} from "@/lib/queries/fpl-team";
import { parseStretchStep } from "@/lib/utils/fpl-replacements";

/**
 * The replacement finder's data: every candidate in one band, for one of the
 * signed-in manager's fifteen.
 *
 *   GET ?el=<element id>&gw=<gameweek?>&band=affordable
 *   GET ?el=<element id>&gw=<gameweek?>&band=stretch&st=<0.1|0.2|0.5>
 *
 * WHAT IT REPLACED: two Server Actions, `loadFplReplacements` (baseline + the
 * first twenty of each band) and `loadFplReplacementPage` (every "load more"
 * and every column sort, one round trip each). Each band now arrives whole and
 * the table sorts and reveals batches of 25 in memory — see the note above
 * `getFplAffordableReplacements` in `lib/queries/fpl-team.ts`.
 *
 *
 * THE FIRST SESSION-SCOPED ROUTE UNDER `/api`, so two things differ from its
 * neighbours and both are deliberate:
 *
 *   1. THE MANAGER ID IS READ FROM THE SESSION, NEVER FROM THE QUERY. This is a
 *      public endpoint and every parameter is attacker-supplied. `getProfile()`
 *      re-derives the id on every call, so the worst a forged request achieves
 *      is asking about its OWN squad with a junk element id, which falls out as
 *      `none`. `el` is the only player the caller names, and it is checked
 *      against the fifteen before anything is read.
 *   2. `Cache-Control: private, no-store`, never `public, s-maxage`. The answer
 *      depends on whose cookie came with the request; a shared cache serving
 *      one manager's bank to another is the failure to rule out. The shared
 *      caching happens a layer down, in the RPC's `"use cache"`, keyed on
 *      position and price only.
 *
 * `proxy.ts` gates `/fantasy/team` on a session but puts no auth gate on
 * `/api/*` — only its IP rate limit — so this answers 401 itself. A JSON 401
 * rather than the page's login redirect, because the caller is `fetch`.
 *
 * EVERY RESPONSE CARRIES A `state`, errors included, so the client can switch
 * on the body and use the status only when the body is not ours.
 */

const NO_STORE = { "Cache-Control": "private, no-store" } as const;

function respond(
  body: AffordableResult | StretchResult | PlayerReplaceFailure,
  status = 200,
) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** A positive integer, or null. `"12abc"` is not 12. */
function positiveInt(raw: string | null): number | null {
  if (raw === null || !/^\d{1,6}$/.test(raw)) return null;
  const value = Number(raw);
  return value > 0 ? value : null;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  const elementId = positiveInt(params.get("el"));
  const band = params.get("band");
  const rawGameweek = params.get("gw");
  // Absent is "the current gameweek". Present-but-junk is a 400, not a silent
  // fallback: the page only ever sends what its own URL says, already parsed.
  const gameweek = rawGameweek === null ? null : positiveInt(rawGameweek);

  if (
    elementId === null ||
    (band !== "affordable" && band !== "stretch") ||
    (rawGameweek !== null && gameweek === null)
  ) {
    return NextResponse.json(
      { error: "bad request" },
      { status: 400, headers: NO_STORE },
    );
  }

  const profile = await getProfile();
  if (!profile) return respond({ state: "signed_out" }, 401);

  // Signed in but never linked a team: nothing to replace, and the page above
  // is already showing its "Link your FPL team" notice.
  const managerId = profile.fpl_manager_id ?? null;
  if (!managerId) return respond({ state: "none" });

  // Out-of-range gameweeks are clamped inside, exactly as the pitch's are, so
  // `?gw=99` resolves to the same squad here as on the page.
  const squadResult = await getFplSquad(managerId, gameweek ?? undefined);

  // Every non-`ok` squad state is already rendered by the page around this
  // table — there is no pitch to have clicked a card on otherwise.
  if (squadResult.state === "unavailable") {
    return respond({ state: "unavailable" }, 503);
  }
  if (squadResult.state !== "ok") return respond({ state: "none" });

  const { squad } = squadResult;
  const outgoing = findFplSquadPlayer(squad, elementId);
  if (!outgoing) return respond({ state: "none" });
  // No position and no price, so there is no band to build. Said in words by
  // the section rather than with silence — the reader can see him on the pitch.
  if (!outgoing.isKnown) return respond({ state: "unknown_player" });

  try {
    if (band === "affordable") {
      const data = await getFplAffordableReplacements(squad, elementId);
      return data
        ? respond({ state: "ok", data })
        : respond({ state: "unknown_player" });
    }

    const data = await getFplStretchReplacements(
      squad,
      elementId,
      parseStretchStep(params.get("st") ?? undefined),
    );
    return data
      ? respond({ state: "ok", data })
      : respond({ state: "unknown_player" });
  } catch (error) {
    // The RPC read is already behind `safeFallback`, so this is the unexpected
    // kind — logged, and reported in the same shape as every other failure.
    console.error("player-replace failed:", error);
    return respond({ state: "unavailable" }, 503);
  }
}
