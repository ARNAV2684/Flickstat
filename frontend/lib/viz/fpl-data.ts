import "server-only";

import { supabase } from "@/lib/supabase/client";
import {
  getFplFixtureTicker,
  getFplInjuryList,
  getFplPriceChanges,
  getFplSetPieceTakers,
} from "@/lib/queries/fpl";
import { fold } from "./team-aliases";
import { bad, type VizResult } from "./common";

/* ═══════════════════════════════════════════════════════════
   FPL DATA: numbers for creators, not pictures. Four reads the site already
   makes, from FPL's own published data (our nightly copy of the FPL API):

     injuries        every flagged player: status, news, when it was added,
                     chance of playing next round
     price_changes   real rises and falls over the last N days
     fixtures        each club's next N gameweeks with FPL's difficulty
     set_pieces      first and second choice for penalties, free kicks and
                     corners

   Shared filters: position (GKP, DEF, MID, FWD) and club (FPL short name,
   e.g. ARS, or the club's name). Lists are capped so a call is a readable
   answer, not a dump of the game.
   ═══════════════════════════════════════════════════════════ */

export const FPL_POSITIONS = ["GKP", "DEF", "MID", "FWD"] as const;
export const FPL_DATA_TOOLS = ["injuries", "price_changes", "fixtures", "set_pieces"] as const;
export type FplDataTool = (typeof FPL_DATA_TOOLS)[number];
const MAX_ROWS = 60;
const STATUS: Record<string, string> = { a: "available", d: "doubtful", i: "injured", s: "suspended", u: "unavailable", n: "not in the squad" };

export interface FplDataResult {
  tool: FplDataTool;
  filters: Record<string, string | number | null>;
  summary: string;
  rows: Record<string, string | number | boolean | null>[];
  /** Set when the list was cut at MAX_ROWS. */
  truncated?: number;
}

async function lastFinishedEvent(): Promise<number | null> {
  const { data, error } = await supabase.rpc("get_fpl_current_event");
  if (error) return null;
  return ((data ?? [])[0] as { last_finished?: number } | undefined)?.last_finished ?? null;
}

/** Club filter: an FPL short name (ARS) or a name ("Arsenal", "Man Utd"). */
async function clubResolver() {
  const ticker = await getFplFixtureTicker();
  const byShort = new Map<string, string>();
  for (const f of ticker) byShort.set(f.short_name.toUpperCase(), f.club);
  const names = [...new Set(ticker.map((f) => f.club))];
  return {
    shorts: [...byShort.keys()].sort(),
    /** The club name the rows carry, or null when nothing matches. */
    resolve(input: string): string | null {
      const short = byShort.get(input.toUpperCase());
      if (short) return short;
      const t = fold(input);
      return names.find((n) => fold(n) === t) ?? names.find((n) => fold(n).startsWith(t)) ?? null;
    },
  };
}

function cap<T>(rows: T[]): { rows: T[]; truncated?: number } {
  return rows.length > MAX_ROWS ? { rows: rows.slice(0, MAX_ROWS), truncated: rows.length } : { rows };
}

export async function fplData(tool: string, p: Record<string, string | undefined>): Promise<VizResult<FplDataResult>> {
  if (!FPL_DATA_TOOLS.includes(tool as FplDataTool)) return bad("tool", tool, FPL_DATA_TOOLS);
  return fplDataFor(tool as FplDataTool, p);
}

async function fplDataFor(tool: FplDataTool, p: Record<string, string | undefined>): Promise<VizResult<FplDataResult>> {
  const position = p.position?.toUpperCase();
  if (position && !FPL_POSITIONS.includes(position as "GKP")) return bad("position", p.position!, FPL_POSITIONS);
  const clubs = await clubResolver();
  const club = p.club ? clubs.resolve(p.club) : null;
  if (p.club && !club) {
    const r = bad("club", p.club, clubs.shorts);
    return r.ok ? r : { ...r, error: `${r.error} FPL covers Premier League clubs only.` };
  }
  const keep = (r: { position_short?: string; club?: string }) => (!position || r.position_short === position) && (!club || r.club === club);

  if (tool === "injuries") {
    const all = (await getFplInjuryList(0)).filter(keep).sort((a, b) => (b.ownership ?? 0) - (a.ownership ?? 0));
    const { rows, truncated } = cap(all);
    return {
      ok: true,
      data: {
        tool, filters: { position: position ?? null, club },
        summary: `${all.length} flagged players${club ? ` at ${club}` : ""}${position ? ` (${position})` : ""}, most-owned first.`,
        rows: rows.map((r) => ({
          player: r.player_name ?? r.web_name, slug: r.slug, club: r.club, position: r.position_short, price: r.price,
          ownership: r.ownership, status: STATUS[r.status] ?? r.status, news: r.news, news_added: r.news_added, chance_next_round: r.chance_next,
        })),
        ...(truncated ? { truncated } : {}),
      },
    };
  }

  if (tool === "price_changes") {
    const days = p.days ? Number(p.days) : 7;
    if (!Number.isInteger(days) || days < 1 || days > 30) return { ok: false, status: 400, param: "days", error: "days is a whole number from 1 to 30." };
    const direction = p.direction ?? "all";
    if (!["all", "rise", "fall"].includes(direction)) return bad("direction", direction, ["all", "rise", "fall"]);
    const all = (await getFplPriceChanges(days))
      .filter(keep)
      .filter((r) => direction === "all" || (direction === "rise") === r.delta > 0)
      .sort((a, b) => b.changed_at.localeCompare(a.changed_at) || (b.ownership ?? 0) - (a.ownership ?? 0));
    const rises = all.filter((r) => r.delta > 0).length;
    const { rows, truncated } = cap(all);
    return {
      ok: true,
      data: {
        tool, filters: { days, direction, position: position ?? null, club },
        summary: `${all.length} price changes in the last ${days} days: ${rises} rises, ${all.length - rises} falls.`,
        rows: rows.map((r) => ({
          player: r.player_name ?? r.web_name, slug: r.slug, club: r.club, position: r.position_short,
          old_price: r.old_price, new_price: r.new_price, change: r.delta, changed_at: r.changed_at, gameweek: r.event_id, ownership: r.ownership,
        })),
        ...(truncated ? { truncated } : {}),
      },
    };
  }

  if (tool === "fixtures") {
    const n = p.gameweeks ? Number(p.gameweeks) : 5;
    if (!Number.isInteger(n) || n < 1 || n > 8) return { ok: false, status: 400, param: "gameweeks", error: "gameweeks is a whole number from 1 to 8." };
    const last = await lastFinishedEvent();
    if (last == null) return { ok: false, status: 404, error: "The FPL season calendar is not available right now." };
    const ticker = (await getFplFixtureTicker(last + 1, last + n)).filter((f) => !club || f.club === club);
    const byClub = new Map<string, { club: string; short: string; fixtures: string[]; difficulty: number }>();
    for (const f of ticker.sort((a, b) => a.event_id - b.event_id)) {
      const g = byClub.get(f.club) ?? { club: f.club, short: f.short_name, fixtures: [], difficulty: 0 };
      g.fixtures.push(`GW${f.event_id} ${f.opponent_short} (${f.is_home ? "H" : "A"}) ${f.difficulty}`);
      g.difficulty += f.difficulty;
      byClub.set(f.club, g);
    }
    const rows = [...byClub.values()].sort((a, b) => a.difficulty - b.difficulty);
    return {
      ok: true,
      data: {
        tool, filters: { gameweeks: n, club, from_gameweek: last + 1 },
        summary: `Fixtures for GW${last + 1} to GW${last + n}, easiest run first (FPL difficulty, 1 easy to 5 hard).${rows[0] ? ` Easiest: ${rows[0].club}.` : ""}`,
        rows: rows.map((r) => ({ club: r.club, short: r.short, fixtures: r.fixtures.join("; "), total_difficulty: r.difficulty })),
      },
    };
  }

  // set_pieces
  const takers = (await getFplSetPieceTakers()).filter(keep);
  const rows = takers
    .filter((r) => (r.penalties_order ?? 9) <= 2 || (r.freekicks_order ?? 9) <= 2 || (r.corners_order ?? 9) <= 2)
    .sort((a, b) => a.club.localeCompare(b.club) || (a.penalties_order ?? 9) - (b.penalties_order ?? 9));
  return {
    ok: true,
    data: {
      tool, filters: { position: position ?? null, club },
      summary: `First and second choice set-piece takers${club ? ` at ${club}` : ", every club"} (1 = first choice).`,
      rows: rows.map((r) => ({
        player: r.player_name ?? r.web_name, slug: r.slug, club: r.club, position: r.position_short, price: r.price, ownership: r.ownership,
        penalties: r.penalties_order, free_kicks: r.freekicks_order, corners: r.corners_order,
      })),
    },
  };
}
