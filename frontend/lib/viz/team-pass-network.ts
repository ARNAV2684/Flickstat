import "server-only";

import { getTeamAnalytics } from "@/lib/queries/team";
import { bad, type VizResult } from "./common";
import { nameSlug } from "./match-common";
import { loadTeam } from "./team-common";

/* ═══════════════════════════════════════════════════════════
   TEAM PASS NETWORK (the season one, components/team/pass-network.tsx).
   Every control the card shows:

     season      the team page's season switcher
     min_passes  the card's Min passes steps: all, or the round numbers it
                 takes from this network's strongest pair (about 17% and 40%,
                 an empty or repeated step dropped); differ per club and season
     direction   both, received or given: which way a link is read
     player      focus one player, as tapping him (or a pair row) does

   buildNetwork's pair totals and thresholdSteps are mirrored (a client module).
   ═══════════════════════════════════════════════════════════ */

const ROUND_STEPS = [10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 120, 150, 200, 250, 300, 400, 500, 750, 1000];
function thresholdSteps(maxPairTotal: number): number[] {
  const roundAtMost = (v: number) => ROUND_STEPS.filter((n) => n <= v).pop() ?? 0;
  const steps = [0];
  for (const share of [0.17, 0.4]) {
    const v = roundAtMost(maxPairTotal * share);
    if (v > steps[steps.length - 1]) steps.push(v);
  }
  return steps;
}

const DIR_BY_PARAM = { both: "both", received: "rec", given: "given" } as const;
export const NETWORK_DIRECTIONS = Object.keys(DIR_BY_PARAM) as (keyof typeof DIR_BY_PARAM)[];

type Player = { player_id: string; name: string; short_name: string; avg_x: number; avg_y: number; passes: number };
type Conn = { from_id: string; to_id: string; count: number };

export interface TeamPassNetworkData {
  context: string[];
  team: { slug: string; name: string };
  season: { startYear: number };
  filters: { season: number; min_passes: string; direction: string; player: string | null };
  options: { season: number[]; min_passes: string[]; direction: string[]; player: { value: string; name: string }[] };
  summary: { topPairs: { pair: string; passes: number }[]; focus: { player: string; partners: { name: string; given: number; received: number }[] } | null };
  props: {
    players: Player[];
    connections: Conn[];
    teamName: string;
    teamColour: string;
    competitionLabel: string;
    initial: { focusId: string | null; dir: "both" | "rec" | "given"; thrIdx: number };
  };
  dataVersion: string;
}

export async function loadTeamPassNetwork(
  slug: string,
  params: { season?: string; min_passes?: string; direction?: string; player?: string },
): Promise<VizResult<TeamPassNetworkData>> {
  const loaded = await loadTeam(slug, params.season);
  if (!loaded.ok) return loaded;
  const t = loaded.data;
  const analytics = await getTeamAnalytics(t.team.lens_team_id, t.scope);
  const players = (analytics?.pass_network?.players ?? []) as Player[];
  const connections = (analytics?.pass_network?.connections ?? []) as Conn[];
  if (players.length === 0) return { ok: false, status: 404, error: `${t.team.name} has no pass network for ${t.seasonLabel}.` };

  const dirParam = (params.direction ?? "both") as keyof typeof DIR_BY_PARAM;
  if (!(dirParam in DIR_BY_PARAM)) return bad("direction", dirParam, NETWORK_DIRECTIONS);

  /* Pair totals, as buildNetwork counts them. */
  const ids = new Set(players.map((p) => p.player_id));
  const sent = new Map<string, number>();
  for (const c of connections) {
    if (!ids.has(c.from_id) || !ids.has(c.to_id) || c.from_id === c.to_id || !(c.count > 0)) continue;
    sent.set(`${c.from_id}>${c.to_id}`, (sent.get(`${c.from_id}>${c.to_id}`) ?? 0) + c.count);
  }
  const count = (a: string, b: string) => sent.get(`${a}>${b}`) ?? 0;
  const pairs: { a: Player; b: Player; total: number }[] = [];
  for (let i = 0; i < players.length; i++)
    for (let j = i + 1; j < players.length; j++) {
      const total = count(players[i].player_id, players[j].player_id) + count(players[j].player_id, players[i].player_id);
      if (total > 0) pairs.push({ a: players[i], b: players[j], total });
    }
  pairs.sort((x, y) => y.total - x.total);
  const steps = thresholdSteps(pairs[0]?.total ?? 0);
  const stepValues = ["all", ...steps.slice(1).map(String)];
  const minParam = params.min_passes ?? "all";
  const thrIdx = minParam === "all" ? 0 : steps.indexOf(Number(minParam));
  if (thrIdx <= 0 && minParam !== "all") return bad("min_passes", minParam, stepValues);

  const handles = [...players].sort((a, b) => b.passes - a.passes).map((p) => ({ value: nameSlug(p.name), name: p.name }));
  const focus = params.player ? players.find((p) => nameSlug(p.name) === params.player) ?? null : null;
  if (params.player && !focus) return bad("player", params.player, handles.map((h) => h.value));

  const partners = focus
    ? players
        .filter((p) => p.player_id !== focus.player_id)
        .map((p) => ({ name: p.name, given: count(focus.player_id, p.player_id), received: count(p.player_id, focus.player_id) }))
        .filter((p) => p.given + p.received > 0)
        .sort((x, y) => y.given + y.received - (x.given + x.received))
        .slice(0, 5)
    : [];

  return {
    ok: true,
    data: {
      context: t.context,
      team: { slug: t.slug, name: t.team.name },
      season: { startYear: t.season.season_start_year },
      filters: { season: t.season.season_start_year, min_passes: minParam, direction: dirParam, player: focus ? nameSlug(focus.name) : null },
      options: { season: t.seasons.map((s) => s.season_start_year), min_passes: stepValues, direction: NETWORK_DIRECTIONS, player: handles },
      summary: {
        topPairs: pairs.slice(0, 5).map((p) => ({ pair: `${p.a.name} and ${p.b.name}`, passes: p.total })),
        focus: focus ? { player: focus.name, partners } : null,
      },
      props: {
        players,
        connections,
        teamName: t.team.name,
        teamColour: t.colour,
        competitionLabel: `${t.seasonLabel} · ${t.competitionName}`,
        initial: { focusId: focus?.player_id ?? null, dir: DIR_BY_PARAM[dirParam], thrIdx },
      },
      dataVersion: `${players.length}:${connections.length}:${pairs[0]?.total ?? 0}`,
    },
  };
}
