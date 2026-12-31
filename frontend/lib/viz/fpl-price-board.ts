import "server-only";

import { getFplPriceBoard, type FplPriceBoard } from "@/lib/queries/fpl-prices";
import {
  filterPriceRows,
  isPriceLocked,
  nextPriceDeadline,
  NO_PRICE_FILTERS,
  PRICE_BATCH as BATCH,
  priceForecast,
  sortByLikelihood,
  type PriceFilters,
} from "@/lib/utils/fpl-prices";
import { bad, type VizResult } from "./common";

/* ═══════════════════════════════════════════════════════════
   FPL PRICE BOARD: /fantasy/fpl-price-changes, every Premier League player's
   progress towards tonight's price change, sorted by how likely it is.

   Every control the board shows that is not about the reader's own account:
   direction (all / rising / falling), likely (only "very likely" and "set
   to"), locked (only players whose price is locked until a deadline),
   position, club, search, and show (the "show more" button, in its batches of
   30). The "my squad" and "watchlist" views belong to a signed-in reader and
   are not offered. The entity is the league: slug premier-league.
   ═══════════════════════════════════════════════════════════ */

export const PRICE_DIRECTIONS = ["all", "rising", "falling"] as const;
export const PRICE_POSITIONS = ["GKP", "DEF", "MID", "FWD"] as const;
const ONOFF = ["on", "off"] as const;

export interface FplPriceBoardData {
  context: string[];
  league: { slug: string; name: string };
  filters: Record<string, string | number | null>;
  options: Record<string, readonly (string | number)[]>;
  summary: { text: string; numbers: Record<string, number> };
  props: { board: FplPriceBoard; now: number; initial: { filters: Partial<PriceFilters>; visible: number } };
  dataVersion: string;
}

export async function loadFplPriceBoard(
  slug: string,
  p: { direction?: string; likely?: string; locked?: string; position?: string; club?: string; search?: string; show?: string },
): Promise<VizResult<FplPriceBoardData>> {
  if (slug !== "premier-league") return { ok: false, status: 404, error: `The price board is the Premier League's: slug "premier-league".` };
  const board = await getFplPriceBoard();
  if (!board || board.rows.length === 0) return { ok: false, status: 404, error: "The price board has no data right now." };

  const direction = (p.direction ?? "all") as PriceFilters["direction"];
  if (!PRICE_DIRECTIONS.includes(direction)) return bad("direction", direction, PRICE_DIRECTIONS);
  for (const [k, v] of [["likely", p.likely], ["locked", p.locked]] as const) {
    if (v !== undefined && !ONOFF.includes(v as "on")) return bad(k, v, ONOFF);
  }
  const position = p.position ?? "";
  if (position && !PRICE_POSITIONS.includes(position as "GKP")) return bad("position", position, PRICE_POSITIONS);
  const clubs = [...new Set(board.rows.map((r) => r.clubShort).filter(Boolean))].sort();
  const club = p.club ? p.club.toUpperCase() : "";
  if (club && !clubs.includes(club)) return bad("club", p.club!, clubs);
  const search = (p.search ?? "").trim().slice(0, 40);

  const filters: PriceFilters = {
    ...NO_PRICE_FILTERS,
    direction,
    likelyOnly: p.likely === "on",
    lockedOnly: p.locked === "on",
    position,
    club,
    search,
  };
  const now = Date.now();
  const deadline = nextPriceDeadline(board.deadlines, now);
  const cutoff = deadline ? Date.parse(deadline) : now;
  const shown = filterPriceRows(sortByLikelihood(board.rows, cutoff), filters, cutoff);

  // The first batch always; another for each further 30 the list holds, as
  // the show-more button offers them.
  const steps: number[] = [BATCH];
  for (let n = BATCH * 2; n - BATCH < shown.length; n += BATCH) steps.push(n);
  const show = p.show ? Number(p.show) : BATCH;
  if (p.show && !steps.includes(show)) return bad("show", p.show, steps.map(String));

  const line = (r: (typeof shown)[number]) => {
    const f = priceForecast(r, cutoff);
    return `${r.webName} (${r.clubShort}, £${r.price.toFixed(1)}m${r.percent != null ? `, ${r.percent > 0 ? "+" : ""}${r.percent.toFixed(0)}%` : ""}${f ? `, ${f.label.toLowerCase()}` : ""}${isPriceLocked(r, cutoff) ? ", locked" : ""})`;
  };
  const rises = shown.filter((r) => priceForecast(r, cutoff)?.direction === "rise");
  const falls = shown.filter((r) => priceForecast(r, cutoff)?.direction === "fall");
  const text =
    `FPL price board${deadline ? `, next update ${deadline.slice(0, 16).replace("T", " ")} UTC` : ""}: ${shown.length} players shown. ` +
    (rises.length ? `Likely to rise: ${rises.slice(0, 5).map(line).join("; ")}. ` : "No likely risers. ") +
    (falls.length ? `Likely to fall: ${falls.slice(0, 5).map(line).join("; ")}.` : "No likely fallers.");

  return {
    ok: true,
    data: {
      context: ["Premier League", "FPL price changes"],
      league: { slug, name: "Premier League" },
      filters: { direction, likely: filters.likelyOnly ? "on" : "off", locked: filters.lockedOnly ? "on" : "off", position: position || null, club: club || null, search: search || null, show },
      options: { direction: PRICE_DIRECTIONS, likely: ONOFF, locked: ONOFF, position: PRICE_POSITIONS, club: clubs, show: steps },
      summary: { text, numbers: { shown: shown.length, likely_rises: rises.length, likely_falls: falls.length } },
      props: { board, now, initial: { filters, visible: show } },
      dataVersion: `${board.updatedAt ?? ""}:${board.rows.length}`,
    },
  };
}
