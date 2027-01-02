import "server-only";

import { getMatchPassNetwork } from "@/lib/queries/match";
import type { MatchPassNetwork, PassNetworkConnection, PassNetworkPlayer } from "@/types/match";
import { bad, type VizResult, poss } from "./common";
import { loadMatch, nameSlug } from "./match-common";

/* ═══════════════════════════════════════════════════════════
   MATCH PASS NETWORK. Every control the card shows
   (components/match/match-pass-network.tsx):

     side        the team toggle: home or away
     min_passes  the "Min passes" steps: all, or one of the two steps the
                 card computes for THAT side in THAT match (about 25% and
                 50% of its busiest pair), so the values differ per match
     player      focus one player, as tapping them does (by name)
     link        one passing pair, as tapping it does: two names joined by
                 a comma, either order. It must clear min_passes, as only
                 the pairs drawn can be tapped.

   player and link are exclusive, as on the card (picking one clears the
   other). The pair-building and the steps mirror the card's own
   buildPairs / minThresholds (a client module), so the numbers match.
   ═══════════════════════════════════════════════════════════ */

interface Pair {
  key: string;
  a: string;
  b: string;
  ab: number;
  ba: number;
  w: number;
}

/** The card's buildPairs: one undirected pair per two players, the busier
 *  direction first. */
function buildPairs(connections: PassNetworkConnection[], ids: Set<string>): Pair[] {
  const map = new Map<string, Pair>();
  for (const c of connections) {
    if (!ids.has(c.from_id) || !ids.has(c.to_id) || c.from_id === c.to_id) continue;
    const [lo, hi] = c.from_id < c.to_id ? [c.from_id, c.to_id] : [c.to_id, c.from_id];
    const key = `${lo}|${hi}`;
    const p = map.get(key) ?? { key, a: lo, b: hi, ab: 0, ba: 0, w: 0 };
    if (c.from_id === lo) p.ab += c.count;
    else p.ba += c.count;
    p.w += c.count;
    map.set(key, p);
  }
  return [...map.values()].map((p) => (p.ba > p.ab ? { ...p, a: p.b, b: p.a, ab: p.ba, ba: p.ab } : p));
}

/** The card's minThresholds: "All" plus two steps scaled to the busiest pair. */
function minThresholds(maxPair: number): number[] {
  const t1 = Math.max(2, Math.round(maxPair * 0.25));
  const t2 = Math.max(t1 + 1, Math.round(maxPair * 0.5));
  return [0, t1, t2];
}

export interface PassNetworkData {
  context: string[];
  match: { slug: string; home: string; away: string };
  filters: { side: "home" | "away"; min_passes: string; player: string | null; link: string | null };
  options: {
    side: string[];
    /** Per side, since each team's steps are its own. */
    min_passes: { home: string[]; away: string[] };
    player: { home: { value: string; name: string; passes: number }[]; away: { value: string; name: string; passes: number }[] };
    /** The pairs drawn at this side and min_passes, busiest first: each a value for `link`. */
    link: { value: string; passes: number; forward: number; back: number }[];
  };
  summary: {
    team: string;
    teamPasses: number;
    pairsShown: number;
    topPairs: { pair: string; passes: number }[];
    focus: { player: string; partners: { name: string; to: number; from: number }[] } | null;
    link: { pair: string; forward: string; back: string } | null;
  };
  props: {
    passNetwork: MatchPassNetwork;
    homeTeam: string;
    awayTeam: string;
    homeBadge: string | null;
    awayBadge: string | null;
    homeColour: string;
    awayColour: string;
    homeScore: number | null;
    awayScore: number | null;
    initial: { side: "home" | "away"; minIdx: number; player: string | null; pair: string | null };
  };
  dataVersion: string;
}

export interface PassNetworkParams {
  side?: string;
  min_passes?: string;
  player?: string;
  link?: string;
}

export async function loadMatchPassNetwork(slug: string, params: PassNetworkParams): Promise<VizResult<PassNetworkData>> {
  const loaded = await loadMatch(slug);
  if (!loaded.ok) return loaded;
  const { match, context } = loaded.data;
  if (!match.ws_match_id) return { ok: false, status: 404, error: "This match has no event data, so no pass network." };

  const net = await getMatchPassNetwork(match.ws_match_id);
  if (!net?.home?.players?.length || !net?.away?.players?.length) {
    return { ok: false, status: 404, error: "This match has no pass network yet." };
  }

  const side = (params.side ?? "home") as "home" | "away";
  if (side !== "home" && side !== "away") return bad("side", params.side!, ["home", "away"]);

  /* Each side's players, pairs and steps, as the card derives them. */
  const sideData = (s: "home" | "away") => {
    const players = net[s].players;
    const ids = new Set(players.map((p) => p.player_id));
    const pairs = buildPairs(net[s].connections, ids);
    const steps = minThresholds(Math.max(...pairs.map((p) => p.w), 1));
    const handle = new Map(players.map((p) => [nameSlug(p.name), p] as const));
    return { players, pairs, steps, handle };
  };
  const home = sideData("home");
  const away = sideData("away");
  const cur = side === "home" ? home : away;
  const stepValues = (d: typeof home) => ["all", ...d.steps.slice(1).map(String)];

  const minParam = params.min_passes ?? "all";
  const minIdx = minParam === "all" ? 0 : cur.steps.indexOf(Number(minParam));
  if (minIdx <= 0 && minParam !== "all") return bad("min_passes", minParam, stepValues(cur));
  const minPasses = cur.steps[minIdx];
  const shown = cur.pairs.filter((p) => p.w >= minPasses).sort((a, b) => b.w - a.w);

  const byId = new Map(cur.players.map((p) => [p.player_id, p]));
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const handleOf = (id: string) => nameSlug(nameOf(id));
  const playerList = (d: typeof home) =>
    [...d.players].sort((a, b) => b.passes - a.passes).map((p) => ({ value: nameSlug(p.name), name: p.name, passes: p.passes }));

  if (params.player && params.link) {
    return { ok: false, status: 400, error: "Give player or link, not both: on the card, picking one clears the other.", param: "link" };
  }

  /* player: one of this side's players. */
  let focus: PassNetworkPlayer | null = null;
  if (params.player) {
    focus = cur.handle.get(params.player) ?? null;
    if (!focus) return bad("player", params.player, playerList(cur).map((p) => p.value));
  }

  /* link: two of this side's players with a pair drawn at this min_passes. */
  let pair: Pair | null = null;
  if (params.link) {
    const names = params.link.split(",").map((s) => s.trim()).filter(Boolean);
    const [p1, p2] = names.map((n) => cur.handle.get(n));
    if (names.length !== 2 || !p1 || !p2) {
      return { ok: false, status: 400, param: "link", error: `link takes two of ${poss(side === "home" ? match.home_team : match.away_team)} players, comma-separated. Drawn pairs: ${shown.slice(0, 12).map((p) => `${handleOf(p.a)},${handleOf(p.b)}`).join("; ")}` };
    }
    const [lo, hi] = p1.player_id < p2.player_id ? [p1.player_id, p2.player_id] : [p2.player_id, p1.player_id];
    pair = shown.find((p) => p.key === `${lo}|${hi}`) ?? null;
    if (!pair) {
      const any = cur.pairs.find((p) => p.key === `${lo}|${hi}`);
      return {
        ok: false,
        status: 400,
        param: "link",
        error: any ? `${p1.name} and ${p2.name} exchanged ${any.w} passes, under min_passes=${minParam}. Lower min_passes to pick them.` : `${p1.name} and ${p2.name} did not pass to each other.`,
      };
    }
  }

  const teamName = side === "home" ? match.home_team : match.away_team;
  const partners = focus
    ? cur.pairs
        .filter((p) => p.a === focus!.player_id || p.b === focus!.player_id)
        .map((p) => {
          const isA = p.a === focus!.player_id;
          return { name: nameOf(isA ? p.b : p.a), to: isA ? p.ab : p.ba, from: isA ? p.ba : p.ab, w: p.w };
        })
        .sort((x, y) => y.w - x.w)
        .slice(0, 5)
        .map(({ name, to, from }) => ({ name, to, from }))
    : [];

  return {
    ok: true,
    data: {
      context,
      match: { slug: loaded.data.slug, home: match.home_team, away: match.away_team },
      filters: {
        side,
        min_passes: minParam,
        player: focus ? nameSlug(focus.name) : null,
        link: pair ? `${handleOf(pair.a)},${handleOf(pair.b)}` : null,
      },
      options: {
        side: ["home", "away"],
        min_passes: { home: stepValues(home), away: stepValues(away) },
        player: { home: playerList(home), away: playerList(away) },
        link: shown.map((p) => ({ value: `${handleOf(p.a)},${handleOf(p.b)}`, passes: p.w, forward: p.ab, back: p.ba })),
      },
      summary: {
        team: teamName,
        teamPasses: cur.players.reduce((s, p) => s + p.passes, 0),
        pairsShown: shown.length,
        topPairs: shown.slice(0, 5).map((p) => ({ pair: `${nameOf(p.a)} and ${nameOf(p.b)}`, passes: p.w })),
        focus: focus ? { player: focus.name, partners } : null,
        link: pair ? { pair: `${nameOf(pair.a)} and ${nameOf(pair.b)}`, forward: `${nameOf(pair.a)} to ${nameOf(pair.b)}: ${pair.ab}`, back: `${nameOf(pair.b)} to ${nameOf(pair.a)}: ${pair.ba}` } : null,
      },
      props: {
        passNetwork: net,
        homeTeam: match.home_team,
        awayTeam: match.away_team,
        homeBadge: match.home_badge_url,
        awayBadge: match.away_badge_url,
        // As the match page: raw primaries, a neutral fallback.
        homeColour: match.home_colour ?? "#2e2b2c",
        awayColour: match.away_colour ?? "#2e2b2c",
        homeScore: match.home_score,
        awayScore: match.away_score,
        initial: { side, minIdx, player: focus?.player_id ?? null, pair: pair?.key ?? null },
      },
      dataVersion: `${net.home.connections.length}:${net.away.connections.length}:${match.home_score ?? "-"}`,
    },
  };
}
