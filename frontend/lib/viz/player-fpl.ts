import "server-only";

import { getPlayerBySlug, getPlayerSeasons } from "@/lib/queries/player";
import { getFplPlayerProfile, type FplProfileCurrent } from "@/lib/queries/fpl-profile";
import { bad, type VizResult } from "./common";

/* ═══════════════════════════════════════════════════════════
   PLAYER FPL CARD: the player page's Fantasy Premier League card, which is
   the Fantasy flow's dossier (components/player/fpl/fpl-player-card.tsx).
   It has no controls of its own, so its only filter is the season, and only
   the season under way has the full card: FPL publishes a past season as
   one summary row. Premier League players only, as on the site.
   ═══════════════════════════════════════════════════════════ */

const STATUS: Record<string, string> = { a: "available", d: "doubtful", i: "injured", s: "suspended", u: "unavailable", n: "not in the squad" };

export interface PlayerFplData {
  player: { slug: string; name: string; team: string | null; position: string | null };
  season: { startYear: number; label: string };
  clubNote: null;
  filters: { season: number };
  options: { season: number[] };
  summary: { text: string; numbers: Record<string, number> };
  props: { profile: FplProfileCurrent };
  dataVersion: string;
}

export async function loadPlayerFpl(slug: string, params: { season?: string }): Promise<VizResult<PlayerFplData>> {
  const identity = await getPlayerBySlug(slug);
  if (!identity) return { ok: false, status: 404, error: `No player with slug "${slug}". Use find_player / /v1/resolve to look one up.` };
  const seasons = (await getPlayerSeasons(identity.lens_player_id)).filter((s) => s.competition_code === "EPL");
  if (seasons.length === 0) {
    return { ok: false, status: 404, error: `${identity.name} has no Premier League season with us, so there is no FPL card. FPL covers the Premier League only.` };
  }
  const years = seasons.map((s) => s.season_start_year).sort((a, b) => b - a);
  const year = params.season ? Number(params.season) : years[0];
  if (params.season && !years.includes(year)) return bad("season", params.season, years.map(String));

  const profile = await getFplPlayerProfile(identity.lens_player_id, year);
  if (!profile) return { ok: false, status: 404, error: `${identity.name} is not in Fantasy Premier League for that season.` };
  if (profile.mode !== "current") {
    return { ok: false, status: 400, param: "season", error: `FPL publishes ${profile.seasonLabel} as one summary row, so the full card is the season under way only (season=${years[0]}).` };
  }

  const r = profile.row;
  const next = r.fixtures
    .slice(0, 5)
    .map((f) => (f.opponentShort ? `${f.opponentShort}${f.isHome ? " (H)" : " (A)"}${f.difficulty != null ? ` ${f.difficulty}` : ""}` : "blank"))
    .join(", ");
  const setPieces = [
    r.penalties_order === 1 ? "first-choice penalties" : null,
    r.freekicks_order === 1 ? "first-choice free kicks" : null,
    r.corners_order === 1 ? "first-choice corners" : null,
  ].filter(Boolean);
  const status = STATUS[r.status] ?? r.status;
  const text =
    `${identity.name} (${r.club_short}, ${r.position_short}) in FPL after GW${profile.event}: £${r.price.toFixed(1)}m, ` +
    `${r.ownership != null ? `${r.ownership.toFixed(1)}% owned, ` : ""}${r.total_points} points` +
    `${r.points_per_game != null ? ` (${r.points_per_game.toFixed(1)} a game)` : ""}, form ${r.form != null ? r.form.toFixed(1) : "n/a"}. ` +
    `${status === "available" ? "Available" : `Status: ${status}`}${r.news ? ` (${r.news})` : ""}. ` +
    (setPieces.length ? `On ${setPieces.join(", ")}. ` : "") +
    (profile.defcon ? `DefCon: ${profile.defcon.hits} of ${profile.defcon.apps} matches paid (${profile.defcon.points} points). ` : "") +
    `Next: ${next}.`;

  const numbers: Record<string, number> = { price: r.price, total_points: r.total_points, event: profile.event };
  if (r.ownership != null) numbers.ownership = r.ownership;
  if (r.form != null) numbers.form = r.form;
  if (r.points_per_game != null) numbers.points_per_game = r.points_per_game;
  if (profile.defcon) numbers.defcon_hits = profile.defcon.hits;

  return {
    ok: true,
    data: {
      player: { slug, name: identity.name, team: r.club ?? identity.team_name ?? null, position: r.position_short },
      season: { startYear: year, label: profile.seasonLabel },
      clubNote: null,
      filters: { season: year },
      options: { season: years },
      summary: { text, numbers },
      props: { profile },
      dataVersion: `${profile.event}:${r.price}:${r.total_points}:${r.status}`,
    },
  };
}
