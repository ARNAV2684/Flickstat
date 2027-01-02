import "server-only";

import { choosePlayerClub, onlyClub, type ClubOption } from "./player-club";
import {
  getPlayerBySlug,
  getPlayerDefensiveActions,
  getPlayerSeasons,
  getTeamsForBadges,
  resolvePlayerScope,
  type TeamBadgeInfo,
} from "@/lib/queries/player";
import type { DefensiveAction, DefensiveFilter } from "@/types/player";
import { bad, matchSlug, type VizResult } from "./common";

/* ═══════════════════════════════════════════════════════════
   PLAYER DEFENSIVE ACTIONS MAP. Every control the card shows:

     season   the player page's season switcher
     type     the action tiles: all, tackle, interception, recovery,
              aerial, clearance
     match    all, or one of his matches by match slug
     outcome  the outcome chips: all, won, lost
     action   ONE action, by WhoScored event id: picked, as a click on it
              does, with its detail

   The card's own types are ACTION_TYPES in use-defensive-map-model.ts (a
   client module, so mirrored here); "won" is outcome = Successful, as the
   card's isWon. An action must be one the card is drawing under the other
   filters.
   ═══════════════════════════════════════════════════════════ */

const TYPE_BY_PARAM = {
  tackle: "Tackle",
  interception: "Interception",
  recovery: "BallRecovery",
  aerial: "Aerial",
  clearance: "Clearance",
} as const satisfies Record<string, Exclude<DefensiveFilter, "all">>;
type TypeParam = keyof typeof TYPE_BY_PARAM;
const PARAM_BY_TYPE = Object.fromEntries(Object.entries(TYPE_BY_PARAM).map(([k, v]) => [v, k])) as Record<string, TypeParam>;

export const DEFENSIVE_TYPES = ["all", ...Object.keys(TYPE_BY_PARAM)] as ("all" | TypeParam)[];
export const DEFENSIVE_OUTCOMES = ["all", "won", "lost"] as const;

const won = (a: DefensiveAction) => a.outcome.toLowerCase() === "successful";
const keyOf = (a: DefensiveAction) => `${a.home_team}|${a.away_team}|${a.match_date}`;
/** The card's zoneName (use-defensive-map-model.ts). */
const zoneOf = (a: DefensiveAction) =>
  `${a.y > 67 ? "Left" : a.y < 33 ? "Right" : "Central"} · ${a.x < 33 ? "Defensive third" : a.x < 67 ? "Middle third" : "Attacking third"}`;

export interface ActionListing {
  action: string;
  minute: string;
  type: TypeParam;
  outcome: "won" | "lost";
  zone: string;
  match: string;
}

export interface PlayerDefensiveMapData {
  player: { slug: string; name: string; team: string | null; position: string | null };
  season: { startYear: number; label: string; competition: string; competitionCode: string };
  clubNote: string | null;
  filters: { club: string | null; season: number; type: string; match: string; outcome: string; action: string | null };
  options: { club: ClubOption[];
    season: { value: number; label: string; competition: string }[];
    type: string[];
    match: { value: string; label: string; date: string }[];
    outcome: readonly string[];
    action: ActionListing[];
    action_note?: string;
  };
  summary: {
    actions: number;
    wonPct: number;
    byType: Record<string, number>;
    shown: number;
    selected: ActionListing | null;
  };
  props: {
    actions: DefensiveAction[];
    playerName: string;
    teamName: string | null;
    teams: TeamBadgeInfo[];
    competitionLabel: string;
    initial: { type: DefensiveFilter; match: string; out: "all" | "won" | "lost"; actionId: string | null };
  };
  dataVersion: string;
}

export interface PlayerDefensiveMapParams {
  /** One club: a club slug he played for that season (default: his current club). */
  club?: string;
  season?: string;
  type?: string;
  match?: string;
  outcome?: string;
  action?: string;
}

const MAX_LISTED = 200;

export async function loadPlayerDefensiveMap(
  slug: string,
  params: PlayerDefensiveMapParams,
): Promise<VizResult<PlayerDefensiveMapData>> {
  const identity = await getPlayerBySlug(slug);
  if (!identity) {
    return { ok: false, status: 404, error: `No player with slug "${slug}". Use find_player / /v1/resolve to look one up.` };
  }

  const seasons = (await getPlayerSeasons(identity.lens_player_id)).filter((s) => s.has_events);
  const seasonOptions = seasons.map((s) => ({ value: s.season_start_year, label: s.season_label, competition: s.competition_name }));
  if (params.season && !seasons.some((s) => String(s.season_start_year) === params.season)) {
    return bad("season", params.season, seasonOptions.map((s) => String(s.value)));
  }
  const scope = resolvePlayerScope(seasons, params.season);
  const active = seasons.find((s) => s.season_start_year === scope?.seasonStartYear);
  if (!scope || !active) return { ok: false, status: 404, error: `${identity.name} has no event data yet.` };

  const typeParam = (params.type ?? "all") as "all" | TypeParam;
  if (!DEFENSIVE_TYPES.includes(typeParam)) return bad("type", typeParam, DEFENSIVE_TYPES);
  const outcome = (params.outcome ?? "all") as (typeof DEFENSIVE_OUTCOMES)[number];
  if (!DEFENSIVE_OUTCOMES.includes(outcome)) return bad("outcome", outcome, DEFENSIVE_OUTCOMES);

  const [rawAllClubs, teams] = await Promise.all([
    getPlayerDefensiveActions(identity.lens_player_id, scope),
    getTeamsForBadges(),
  ]);
  /* One club per card (lib/viz/player-club.ts). */
  const clubPick = await choosePlayerClub(identity, scope, active.season_label, params.club);
  if (!clubPick.ok) return clubPick;
  const club = clubPick.data;
  const raw = onlyClub(rawAllClubs, club);
  // The card draws its five known types only.
  const actions = raw.filter((a) => a.event_type in PARAM_BY_TYPE);
  if (actions.length === 0) return { ok: false, status: 404, error: `${identity.name} has no defensive actions${club.options.length > 1 ? ` for ${club.name}` : ""} in ${active.season_label}.` };

  const byKey = new Map<string, { key: string; value: string; label: string; date: string }>();
  for (const a of actions) {
    const key = keyOf(a);
    if (!byKey.has(key)) byKey.set(key, { key, value: matchSlug(a.home_team, a.away_team, a.match_date), label: `${a.home_team} v ${a.away_team}`, date: a.match_date });
  }
  const matches = [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date));
  const matchParam = params.match ?? "all";
  const chosenMatch = matchParam === "all" ? null : matches.find((m) => m.value === matchParam) ?? null;
  if (matchParam !== "all" && !chosenMatch) return bad("match", matchParam, ["all", ...matches.map((m) => m.value)]);

  /* As the model: match, then outcome (what the tiles count), then type
   * (what the pitch draws). */
  const inMatch = chosenMatch ? actions.filter((a) => keyOf(a) === chosenMatch.key) : actions;
  const base = outcome === "all" ? inMatch : inMatch.filter((a) => (outcome === "won") === won(a));
  const type: DefensiveFilter = typeParam === "all" ? "all" : TYPE_BY_PARAM[typeParam];
  const list = type === "all" ? base : base.filter((a) => a.event_type === type);

  const listingOf = (a: DefensiveAction): ActionListing => ({
    action: a.event_id ?? "",
    minute: a.second != null ? `${a.minute}:${String(a.second).padStart(2, "0")}` : `${a.minute}'`,
    type: PARAM_BY_TYPE[a.event_type],
    outcome: won(a) ? "won" : "lost",
    zone: zoneOf(a),
    match: matchSlug(a.home_team, a.away_team, a.match_date),
  });

  const actionParam = params.action ?? null;
  const picked = actionParam ? list.find((a) => a.event_id === actionParam) ?? null : null;
  if (actionParam && !picked) {
    return {
      ok: false,
      status: 400,
      param: "action",
      error: actions.some((a) => a.event_id === actionParam)
        ? "That action is not in this view: check match, type and outcome."
        : "No action with that id. List his actions with /v1/options and a match.",
    };
  }

  // A season is too long to list; a match makes it readable.
  const listSource = chosenMatch ? list : [];
  const byType: Record<string, number> = {};
  for (const k of Object.keys(TYPE_BY_PARAM)) byType[k] = base.filter((a) => a.event_type === TYPE_BY_PARAM[k as TypeParam]).length;

  return {
    ok: true,
    data: {
      player: { slug, name: identity.name, team: club.name || (active.team_name ?? identity.team_name ?? null), position: identity.position ?? null },
      season: { startYear: active.season_start_year, label: active.season_label, competition: active.competition_name, competitionCode: active.competition_code },
      clubNote: club.note,
      filters: { club: club.slug || null, season: active.season_start_year, type: typeParam, match: chosenMatch?.value ?? "all", outcome, action: picked?.event_id ?? null },
      options: { club: club.options,
        season: seasonOptions,
        type: DEFENSIVE_TYPES,
        match: matches.map(({ value, label, date }) => ({ value, label, date })),
        outcome: DEFENSIVE_OUTCOMES,
        action: listSource.slice(0, MAX_LISTED).map(listingOf),
        ...(listSource.length === 0
          ? { action_note: "Give a match to list his actions; a whole season is too many to list." }
          : listSource.length > MAX_LISTED
            ? { action_note: `First ${MAX_LISTED} of ${listSource.length}; narrow with type or outcome.` }
            : {}),
      },
      summary: {
        actions: inMatch.length,
        wonPct: inMatch.length ? Math.round((inMatch.filter(won).length / inMatch.length) * 100) : 0,
        byType,
        shown: list.length,
        selected: picked ? listingOf(picked) : null,
      },
      props: {
        actions: raw,
        playerName: identity.name,
        teamName: club.name || (active.team_name ?? identity.team_name ?? null),
        teams,
        competitionLabel: `${active.season_label} · ${active.competition_name}`,
        initial: { type, match: chosenMatch?.key ?? "all", out: outcome, actionId: picked?.event_id ?? null },
      },
      dataVersion: `${raw.length}:${matches[0]?.date ?? "none"}`,
    },
  };
}
