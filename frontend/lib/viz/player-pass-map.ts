import "server-only";

import { choosePlayerClub, onlyClub, type ClubOption } from "./player-club";
import {
  getPlayerBySlug,
  getPlayerPasses,
  getPlayerSeasons,
  getTeamsForBadges,
  resolvePlayerScope,
  type TeamBadgeInfo,
} from "@/lib/queries/player";
import {
  CORNER_CHIP_THRESHOLD,
  RAW_LAYER_MAX,
  matchKeyOf,
  shape,
  type Shaped,
} from "@/components/player/pass-map-geometry";
import type { PassEvent, PassFilter } from "@/types/player";
import { bad, matchSlug, type VizResult } from "./common";

/* ═══════════════════════════════════════════════════════════
   PLAYER PASS MAP. Every control the card shows, with the card's values
   (docs/VIZ_API_MCP_PLAN.md, and the rule that the API offers exactly what
   the site does):

     season        the player page's season switcher
     filter        all, progressive, key, corner (corner only when the card
                   shows that chip: he has taken enough corners)
     match         all, or one of his matches by match slug
     zone          one of the 24 zones, as clicking it opens it
     zone_outcome  inside an open zone: all, completed, unsuccessful
     zones         on / off, the card's zone switch
     pass          ONE pass, by WhoScored event id: picked, as a click on
                   it does, with its detail panel

   Every value is checked the way the card would allow it: a zone needs
   passes in it, an outcome chip needs passes behind it, a pass must be one
   the card would be drawing. Zones on, zone, outcome and the pass pick are
   the desktop card's (size=wide); the phone card keeps zones on and lists a
   zone's passes instead of splitting them.
   ═══════════════════════════════════════════════════════════ */

export const PASS_FILTERS = ["all", "progressive", "key", "corner"] as const;
export const PASS_ZONE_OUTCOMES = ["all", "completed", "unsuccessful"] as const;

/** 24 zones, 6 columns (own goal to opponent's) x 4 lanes (left touchline
 *  to right). Index = column + 6 * lane, the card's cellOf(). Column names
 *  are the heatmap's, so a zone reads the same on both cards. */
const LANES = ["left", "left-centre", "right-centre", "right"] as const;
const COL_NAMES = ["own-box", "def-third", "own-half", "opp-half", "att-third", "opp-box"] as const;
export const PASS_ZONES: string[] = LANES.flatMap((l) => COL_NAMES.map((c) => `${l}-${c}`));
const zoneSlug = (cell: number) => PASS_ZONES[cell];

export interface PassListing {
  pass: string;
  /** Match clock, minute:second (13:45). */
  minute: string;
  /** The pass's main label: corner, else key pass, else progressive. A pass
   *  can be both a key pass and progressive; the two flags below say so. */
  type: "corner" | "key pass" | "progressive" | "pass";
  progressive: boolean;
  key_pass: boolean;
  outcome: "completed" | "unsuccessful";
  receiver: string | null;
  zone: string;
  from: string;
  to: string;
  match: string;
}

export interface PlayerPassMapData {
  player: { slug: string; name: string; team: string | null; position: string | null };
  season: { startYear: number; label: string; competition: string; competitionCode: string };
  clubNote: string | null;
  filters: { club: string | null;
    season: number;
    filter: PassFilter;
    match: string;
    zone: string | null;
    zone_outcome: string;
    zones: "on" | "off";
    pass: string | null;
  };
  options: { club: ClubOption[];
    season: { value: number; label: string; competition: string }[];
    filter: string[];
    match: { value: string; label: string; date: string }[];
    zone: string[];
    zone_outcome: string[];
    zones: string[];
    /** The passes the card is drawing for this request (a match or a zone
     *  narrows it to a readable list), each addressable by `pass`. */
    pass: PassListing[];
    pass_note?: string;
  };
  summary: {
    passes: number;
    accuracyPct: number;
    progressive: number;
    key: number;
    layer: number;
    selected: PassListing | null;
  };
  props: {
    passes: PassEvent[];
    playerName: string;
    teamColour: string | null;
    teamName: string | null;
    teams: TeamBadgeInfo[];
    competitionLabel: string;
    initial: {
      filter: PassFilter;
      match: string;
      zone: number | null;
      zoneOutcome: "all" | "ok" | "fail";
      zonesOn: boolean;
      passId: string | null;
    };
  };
  dataVersion: string;
}

export interface PlayerPassMapParams {
  /** One club: a club slug he played for that season (default: his current club). */
  club?: string;
  season?: string;
  filter?: string;
  match?: string;
  zone?: string;
  zone_outcome?: string;
  zones?: string;
  pass?: string;
}

const MAX_LISTED = 200;

export async function loadPlayerPassMap(
  slug: string,
  params: PlayerPassMapParams,
): Promise<VizResult<PlayerPassMapData>> {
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

  const [passesAllClubs, teams] = await Promise.all([
    getPlayerPasses(identity.lens_player_id, scope),
    getTeamsForBadges(),
  ]);
  /* One club per card (lib/viz/player-club.ts). */
  const clubPick = await choosePlayerClub(identity, scope, active.season_label, params.club);
  if (!clubPick.ok) return clubPick;
  const club = clubPick.data;
  const passes = onlyClub(passesAllClubs, club);
  if (passes.length === 0) return { ok: false, status: 404, error: `${identity.name} has no passes${club.options.length > 1 ? ` for ${club.name}` : ""} in ${active.season_label}.` };

  /* The card's own shaping: the same ids, cells, corner test and flags. */
  const all = shape(passes);

  /* Filter: the corner chip exists only past the card's threshold. */
  const seasonCorners = all.filter((p) => p.corner).length;
  const filterOptions: string[] = seasonCorners >= CORNER_CHIP_THRESHOLD ? [...PASS_FILTERS] : PASS_FILTERS.filter((f) => f !== "corner");
  const filter = (params.filter ?? "all") as PassFilter;
  if (!filterOptions.includes(filter)) return bad("filter", filter, filterOptions);

  /* Match: his matches, newest first, as the chips. */
  const byKey = new Map<string, { key: string; value: string; label: string; date: string }>();
  for (const p of passes) {
    const key = matchKeyOf(p);
    if (!byKey.has(key)) byKey.set(key, { key, value: matchSlug(p.home_team, p.away_team, p.match_date), label: `${p.home_team} v ${p.away_team}`, date: p.match_date });
  }
  const matches = [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date));
  const matchParam = params.match ?? "all";
  const chosenMatch = matchParam === "all" ? null : matches.find((m) => m.value === matchParam) ?? null;
  if (matchParam !== "all" && !chosenMatch) return bad("match", matchParam, ["all", ...matches.map((m) => m.value)]);

  /* The layer, built as usePassMapModel builds it. */
  const inMatch = chosenMatch ? all.filter((p) => matchKeyOf(p.raw) === chosenMatch.key) : all;
  const openPlay = inMatch.filter((p) => !p.corner);
  const layer: Shaped[] =
    filter === "corner" ? inMatch.filter((p) => p.corner)
    : filter === "progressive" ? openPlay.filter((p) => p.prog)
    : filter === "key" ? openPlay.filter((p) => p.keyP)
    : openPlay;

  /* Zones on/off. */
  const zonesParam = params.zones ?? "on";
  if (zonesParam !== "on" && zonesParam !== "off") return bad("zones", zonesParam, ["on", "off"]);
  const zonesOn = zonesParam === "on";

  /* The single pass, if asked for. */
  const passParam = params.pass ?? null;
  const picked = passParam ? layer.find((p) => p.raw.event_id === passParam) ?? null : null;
  if (passParam && !picked) {
    const why = all.some((p) => p.raw.event_id === passParam)
      ? "That pass is not in this view: check match and filter (a corner needs filter=corner; a key pass is in all, key, and progressive if it was one)."
      : "No pass with that id. List his passes with /v1/options (give a match).";
    return { ok: false, status: 400, error: why, param: "pass" };
  }

  /* Zone: a click on a zone with passes in it. Asking for a pass with zones
   * on and too many passes to draw opens its zone first, as a reader would. */
  const zoneParam = params.zone ?? null;
  let zoneIdx: number | null = zoneParam === null ? null : PASS_ZONES.indexOf(zoneParam);
  if (zoneIdx === -1) return bad("zone", zoneParam!, PASS_ZONES);
  if (zoneIdx !== null && !zonesOn) {
    return { ok: false, status: 400, error: "zone needs zones=on: with zones off the card draws every pass and has no zones to open.", param: "zone" };
  }
  const zoneCounts = new Map<number, number>();
  for (const p of layer) zoneCounts.set(p.cell, (zoneCounts.get(p.cell) ?? 0) + 1);
  const liveZones = PASS_ZONES.filter((_, i) => zoneCounts.has(i));
  if (zoneIdx !== null && !zoneCounts.has(zoneIdx)) return bad("zone", zoneParam!, liveZones);
  if (picked && zonesOn && zoneIdx === null && layer.length > RAW_LAYER_MAX) zoneIdx = picked.cell;
  if (picked && zoneIdx !== null && picked.cell !== zoneIdx) {
    return { ok: false, status: 400, error: `That pass starts in ${zoneSlug(picked.cell)}, not ${zoneSlug(zoneIdx)}. Drop zone, or use zone=${zoneSlug(picked.cell)}.`, param: "pass" };
  }

  /* Zone outcome: the open zone's chips, only those with passes behind them. */
  const zoneAll = zoneIdx === null ? [] : layer.filter((p) => p.cell === zoneIdx);
  const outcomeOptions = zoneIdx === null ? [] : PASS_ZONE_OUTCOMES.filter((o) =>
    o === "all" ? true : o === "completed" ? zoneAll.some((p) => p.ok) : zoneAll.some((p) => !p.ok),
  );
  const outcomeParam = params.zone_outcome ?? "all";
  if (outcomeParam !== "all") {
    if (zoneIdx === null) return { ok: false, status: 400, error: "zone_outcome needs a zone: it is a chip inside an open zone.", param: "zone_outcome" };
    if (!outcomeOptions.includes(outcomeParam as (typeof PASS_ZONE_OUTCOMES)[number])) return bad("zone_outcome", outcomeParam, outcomeOptions);
  }
  const zoneOutcome = outcomeParam === "completed" ? "ok" : outcomeParam === "unsuccessful" ? "fail" : "all";
  if (picked && zoneOutcome !== "all" && picked.ok !== (zoneOutcome === "ok")) {
    return { ok: false, status: 400, error: `That pass was ${picked.ok ? "completed" : "unsuccessful"}; it is not under zone_outcome=${outcomeParam}.`, param: "pass" };
  }

  /* What the card is drawing, the passes a reader could click. */
  const drawn = !zonesOn ? layer : zoneIdx !== null ? zoneAll.filter((p) => zoneOutcome === "all" || p.ok === (zoneOutcome === "ok")) : layer.length <= RAW_LAYER_MAX ? layer : [];
  const listingOf = (p: Shaped): PassListing => ({
    pass: p.raw.event_id ?? "",
    minute: p.raw.second != null ? `${p.raw.minute}:${String(p.raw.second).padStart(2, "0")}` : `${p.raw.minute}'`,
    type: p.corner ? "corner" : p.keyP ? "key pass" : p.prog ? "progressive" : "pass",
    progressive: !!p.prog,
    key_pass: !!p.keyP,
    outcome: p.ok ? "completed" : "unsuccessful",
    receiver: p.raw.receiver_name ?? null,
    zone: zoneSlug(p.cell),
    from: p.from,
    to: p.to,
    match: matchSlug(p.raw.home_team, p.raw.away_team, p.raw.match_date),
  });
  // A season of passes is too long to list; a match or a zone makes it readable.
  const listSource = drawn.length ? drawn : chosenMatch ? layer : [];
  const listed = listSource.slice(0, MAX_LISTED).map(listingOf);

  const ok = openPlay.filter((p) => p.ok).length;
  const competitionLabel = `${active.season_label} · ${active.competition_name}`;

  return {
    ok: true,
    data: {
      player: { slug, name: identity.name, team: club.name || (active.team_name ?? identity.team_name ?? null), position: identity.position ?? null },
      season: { startYear: active.season_start_year, label: active.season_label, competition: active.competition_name, competitionCode: active.competition_code },
      clubNote: club.note,
      filters: { club: club.slug || null,
        season: active.season_start_year,
        filter,
        match: chosenMatch?.value ?? "all",
        zone: zoneIdx === null ? null : zoneSlug(zoneIdx),
        zone_outcome: outcomeParam,
        zones: zonesOn ? "on" : "off",
        pass: picked?.raw.event_id ?? null,
      },
      options: { club: club.options,
        season: seasonOptions,
        filter: filterOptions,
        match: matches.map(({ value, label, date }) => ({ value, label, date })),
        zone: liveZones,
        zone_outcome: outcomeOptions,
        zones: ["on", "off"],
        pass: listed,
        ...(listSource.length > MAX_LISTED
          ? { pass_note: `First ${MAX_LISTED} of ${listSource.length}; narrow with match, filter or zone.` }
          : listSource.length === 0
            ? { pass_note: "Give a match (or a zone) to list his passes; a whole season is too many to list." }
            : {}),
      },
      summary: {
        passes: openPlay.length,
        accuracyPct: openPlay.length ? Math.round((ok / openPlay.length) * 100) : 0,
        progressive: openPlay.filter((p) => p.prog).length,
        key: openPlay.filter((p) => p.keyP).length,
        layer: layer.length,
        selected: picked ? listingOf(picked) : null,
      },
      props: {
        passes,
        playerName: identity.name,
        teamColour: club.colour ?? identity.colour_primary ?? null,
        teamName: club.name || (active.team_name ?? identity.team_name ?? null),
        teams,
        competitionLabel,
        initial: { filter, match: chosenMatch?.key ?? "all", zone: zoneIdx, zoneOutcome, zonesOn, passId: picked?.raw.event_id ?? null },
      },
      dataVersion: `${passes.length}:${matches[0]?.date ?? "none"}`,
    },
  };
}

