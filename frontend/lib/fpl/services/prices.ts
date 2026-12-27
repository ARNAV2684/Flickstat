/**
 * Fantasy service — FPL's own price-change predictor.
 *
 * FPL recalculates this through the day, which is why it is read live when
 * everything else that is the same for every user comes from our nightly copy
 * (see the exception noted in the root CLAUDE.md).
 *
 * REDUCED HERE, before any cache boundary: the bootstrap payload is ~1.7 MB
 * and this keeps a dozen fields of it.
 */

import type { FplRequestOptions } from "../client";
import type { FplPricePrediction, FplPriceSnapshot } from "../types";
import { getBootstrap } from "./events";

/** FPL sends decimals as strings ("-98.2"). Junk or absent becomes null. */
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function getPricePredictions(
  options?: FplRequestOptions,
): Promise<FplPriceSnapshot> {
  const boot = await getBootstrap(options);
  const teams = new Map(boot.teams.map((t) => [t.code, t]));
  const positions = new Map(
    boot.element_types.map((t) => [t.id, t.singular_name_short]),
  );

  const players = boot.elements.map((e): FplPricePrediction => {
    const team = teams.get(e.team_code);
    return {
      code: e.code,
      webName: e.web_name,
      club: team?.name ?? "",
      clubShort: team?.short_name ?? "",
      position: positions.get(e.element_type) ?? "",
      price: e.now_cost / 10,
      ownership: num(e.selected_by_percent),
      status: e.status,
      costChangeEvent: e.cost_change_event ?? 0,
      percent: num(e.price_change_percent),
      // The first projection is the next update; the later ones are not used.
      likelihood: e.price_change_projections?.[0]?.likelihood ?? null,
      lockedUntil: e.price_change_locked_until ?? null,
    };
  });

  return {
    updatedAt: boot.game_config?.status?.price_change_last_updated ?? null,
    deadlines: boot.game_config?.settings?.price_change_deadlines ?? [],
    players,
  };
}
