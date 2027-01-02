import "server-only";
import { ordinal } from "@/components/team/season-trajectory-model";

import type { FoulBoardRow, PressingBoardRow } from "@/types/team";

import { API_ORIGIN, SITE_ORIGIN, type VizResult, poss } from "./common";
import { HEATMAP_FILTERS, HEATMAP_ZONE_ACTIONS, HEATMAP_ZONES, loadPlayerHeatmap, type PlayerHeatmapData } from "./player-heatmap";
import { PASS_FILTERS, PASS_ZONE_OUTCOMES, PASS_ZONES, loadPlayerPassMap, type PlayerPassMapData } from "./player-pass-map";
import { DEFENSIVE_OUTCOMES, DEFENSIVE_TYPES, loadPlayerDefensiveMap, type PlayerDefensiveMapData } from "./player-defensive-map";
import { SHOT_DOT_SIZES, SHOT_FILTERS, SHOT_OUTCOMES, SHOT_ZONES, loadPlayerShotMap, type PlayerShotMapData } from "./player-shot-map";
import { loadMatchPassNetwork, type PassNetworkData } from "./match-pass-network";
import { loadPlayerFpl, type PlayerFplData } from "./player-fpl";
import { PRICE_DIRECTIONS, PRICE_POSITIONS, loadFplPriceBoard, type FplPriceBoardData } from "./fpl-price-board";
import { SAVE_DOT_SIZES, SAVE_FILTERS, SAVE_OUTCOMES, SAVE_ZONES, loadPlayerSaveMap, type PlayerSaveMapData } from "./player-save-map";
import { ATTACK_METRICS, ATTACK_ROUTES, loadMatchAttackRoutes, type AttackRoutesData } from "./match-attack-routes";
import { DOMINANCE_ZONES, ZONE_FILTERS, ZONE_VIEWS, loadMatchZoneDominance, type ZoneDominanceData } from "./match-zone-dominance";
import { MATCH_SHOT_DOT_SIZES, MATCH_SHOT_OUTCOMES, MATCH_SHOT_TEAMS, loadMatchShotMap, type MatchShotMapData } from "./match-shot-map";
import { SCATTER_PRESETS, SCATTER_STATS, SCATTER_TEAMS, loadMatchPlayerScatter, type ScatterData } from "./match-player-scatter";
import { KEY_EVENT_FILTERS, loadMatchKeyEvents, type KeyEventsData } from "./match-key-events";
import { loadMatchLineups, type LineupsData } from "./match-lineups";
import { PRESSING_MODES, PRESSING_THIRDS, PRESSING_TYPES, loadTeamPressingZones, type PressingZonesData } from "./team-pressing-zones";
import { seasonParamDoc } from "./team-common";
import { NETWORK_DIRECTIONS, loadTeamPassNetwork, type TeamPassNetworkData } from "./team-pass-network";
import { CHANCE_LANES, CHANCE_TYPES, CHANCE_VIEWS, CHANCE_ZONES, loadTeamChanceCreation, type ChanceCreationData } from "./team-chance-creation";
import { GOAL_BANDS, GOAL_VIEWS, loadTeamGoalTiming, type GoalTimingData } from "./team-goal-timing";
import {
  FIXTURE_VENUES, FIXTURE_VIEWS, SQUAD_SORTS, STANDINGS_VIEWS, TRAJECTORY_VIEWS,
  loadTeamFixtures, loadTeamFormation, loadTeamHeader, loadTeamSquad, loadTeamStandings, loadTeamTrajectory,
  type FixturesData, type FormationData, type SquadData, type StandingsData as TeamStandingsData, type TeamHeaderData, type TrajectoryData,
} from "./team-more";
import { FOUL_QUADRANTS, PRESSING_METRICS, loadTeamFoulBoard, loadTeamPressingBoard, type FoulBoardData, type PressingBoardData } from "./team-boards";
import { STATS_ROWS, loadMatchExpectedGoals, loadMatchHeader, loadMatchMomentum, loadMatchStats, type ExpectedGoalsData, type HeaderData, type MomentumData, type StatsData } from "./match-static";

/* ═══════════════════════════════════════════════════════════
   VIZ REGISTRY: one entry per card the API serves.

   The embed page, the PNG renderer, the JSON API, the catalog and the MCP
   tools all read this, so a card added here appears everywhere with the
   same parameter names. Ship 1 has one card; the rest follow the same
   shape (docs/VIZ_API_MCP_PLAN.md section 7).
   ═══════════════════════════════════════════════════════════ */

export interface VizParamDoc {
  name: string;
  description: string;
  /** Fixed values; data-dependent ones are listed by /v1/options. */
  values?: readonly string[];
  default: string;
}

export interface VizSummary {
  /** One line an assistant can say about the image. */
  text: string;
  numbers: Record<string, string | number>;
}

export interface VizSpec<T> {
  id: string;
  entity: "player" | "team" | "match" | "league";
  title: string;
  description: string;
  params: VizParamDoc[];
  load: (slug: string, params: Record<string, string | undefined>) => Promise<VizResult<T>>;
  summarize: (data: T) => VizSummary;
  /** The page on flickstat.com this card lives on. */
  pagePath: (slug: string, data: T) => string;
}

const playerHeatmap: VizSpec<PlayerHeatmapData> = {
  id: "player-heatmap",
  entity: "player",
  title: "Player heatmap",
  description:
    "Where a player touches the ball: a heat map over a 6 x 3 zone grid with each zone's share of his touches, for a season or one match, by touch type.",
  params: [
    { name: "season", description: "Season start year, as the player page's season switcher (2026 = 2026/27).", default: "his latest season" },
    { name: "filter", description: "Touch type, as the card's chips.", values: HEATMAP_FILTERS, default: "all" },
    { name: "match", description: "One of his matches by match slug (see /v1/options), or all.", default: "all" },
    { name: "zone", description: "Open one zone, as clicking it does.", values: HEATMAP_ZONES, default: "none" },
    {
      name: "zone_action",
      description: "Inside an open zone, one action type, as the zone's action chips (phone layout: size=portrait). Only the actions that zone holds; see /v1/options with a zone.",
      values: HEATMAP_ZONE_ACTIONS,
      default: "all",
    },
    {
      name: "touch",
      description: "One touch by WhoScored event id, picked as tapping its dot does; opens its zone. List a zone's touches with /v1/options and a zone.",
      default: "none",
    },
  ],
  load: (slug, p) =>
    loadPlayerHeatmap(slug, { club: p.club, season: p.season, filter: p.filter, match: p.match, zone: p.zone, zone_action: p.zone_action, touch: p.touch }),
  summarize: (d) => {
    const what = d.filters.filter === "all" ? "touches" : `${d.filters.filter} touches`;
    const when = d.filters.match === "all" ? `${d.season.label} ${d.season.competition}` : d.options.match.find((m) => m.value === d.filters.match)?.label ?? d.filters.match;
    return {
      text: `${d.player.name}: ${d.summary.touches} ${what} (excl. corners), ${when}. Main zone ${d.summary.mainZone}, ${d.summary.attackingHalfPct}% in the attacking half, over ${d.summary.matches} match${d.summary.matches === 1 ? "" : "es"}.`,
      numbers: {
        touches: d.summary.touches,
        main_zone: d.summary.mainZone,
        attacking_half_pct: d.summary.attackingHalfPct,
        matches: d.summary.matches,
      },
    };
  },
  pagePath: (slug, d) => `/player/${slug}?season=${d.season.startYear}`,
};

const playerPassMap: VizSpec<PlayerPassMapData> = {
  id: "player-pass-map",
  entity: "player",
  title: "Player pass map",
  description:
    "A player's passes: zone-to-zone flow over a 6 x 4 grid, every pass drawn once a zone is opened, by type (progressive, key, corners) for a season or one match, down to a single pass with its receiver.",
  params: [
    { name: "season", description: "Season start year, as the player page's season switcher (2026 = 2026/27).", default: "his latest season" },
    { name: "filter", description: "Pass type, as the card's chips. corner only when he has taken enough corners for the card to show it.", values: PASS_FILTERS, default: "all" },
    { name: "match", description: "One of his matches by match slug (see /v1/options), or all.", default: "all" },
    { name: "zone", description: "Open one zone (where the passes start), as clicking it does. Only zones with passes.", values: PASS_ZONES, default: "none" },
    { name: "zone_outcome", description: "Inside an open zone, the outcome chips. Desktop card (size=wide).", values: PASS_ZONE_OUTCOMES, default: "all" },
    { name: "zones", description: "The card's zones switch: off draws every pass. Desktop card (size=wide).", values: ["on", "off"], default: "on" },
    {
      name: "pass",
      description: "One pass by WhoScored event id, picked as clicking it does, with its detail panel; opens its zone. List passes with /v1/options and a match.",
      default: "none",
    },
  ],
  load: (slug, p) =>
    loadPlayerPassMap(slug, { club: p.club,
      season: p.season, filter: p.filter, match: p.match, zone: p.zone, zone_outcome: p.zone_outcome, zones: p.zones, pass: p.pass,
    }),
  summarize: (d) => {
    const when = d.filters.match === "all" ? `${d.season.label} ${d.season.competition}` : d.options.match.find((m) => m.value === d.filters.match)?.label ?? d.filters.match;
    const sel = d.summary.selected;
    const selText = sel
      ? ` Picked: ${sel.type} at ${sel.minute}, ${sel.outcome}${sel.receiver ? ` to ${sel.receiver}` : ""}, ${sel.from} to ${sel.to}.`
      : "";
    return {
      text: `${d.player.name}, ${when}: ${d.summary.passes} open-play passes, ${d.summary.accuracyPct}% accurate, ${d.summary.progressive} progressive, ${d.summary.key} key passes. Showing ${d.filters.filter === "all" ? "all passes" : d.filters.filter} (${d.summary.layer}).${selText}`,
      numbers: {
        passes: d.summary.passes,
        accuracy_pct: d.summary.accuracyPct,
        progressive: d.summary.progressive,
        key: d.summary.key,
        shown: d.summary.layer,
      },
    };
  },
  pagePath: (slug, d) => `/player/${slug}?season=${d.season.startYear}`,
};

const seasonParam: VizParamDoc = {
  name: "season",
  description: "Season start year, as the player page's season switcher (2026 = 2026/27).",
  default: "his latest season",
};
const matchParam: VizParamDoc = {
  name: "match",
  description: "One of his matches by match slug (see /v1/options), or all.",
  default: "all",
};
const whenOf = (d: { filters: { match: string }; season: { label: string; competition: string }; options: { match: { value: string; label: string }[] } }) =>
  d.filters.match === "all"
    ? `${d.season.label} ${d.season.competition}`
    : d.options.match.find((m) => m.value === d.filters.match)?.label ?? d.filters.match;

const playerDefensiveMap: VizSpec<PlayerDefensiveMapData> = {
  id: "player-defensive-map",
  entity: "player",
  title: "Player defensive actions map",
  description:
    "Every tackle, interception, recovery, aerial and clearance a player made, where on the pitch and whether he won it, for a season or one match, down to a single action.",
  params: [
    seasonParam,
    { name: "type", description: "Action type, as the card's tiles.", values: DEFENSIVE_TYPES, default: "all" },
    matchParam,
    { name: "outcome", description: "As the card's outcome chips.", values: DEFENSIVE_OUTCOMES, default: "all" },
    { name: "action", description: "ONE action by WhoScored event id, picked as clicking it does. List them with /v1/options and a match.", default: "none" },
  ],
  load: (slug, p) => loadPlayerDefensiveMap(slug, { club: p.club, season: p.season, type: p.type, match: p.match, outcome: p.outcome, action: p.action }),
  summarize: (d) => {
    const sel = d.summary.selected;
    return {
      text:
        `${d.player.name}, ${whenOf(d)}: ${d.summary.actions} defensive actions, ${d.summary.wonPct}% won ` +
        `(${Object.entries(d.summary.byType).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(", ")}). Showing ${d.summary.shown}.` +
        (sel ? ` Picked: ${sel.type} at ${sel.minute}, ${sel.outcome}, ${sel.zone}.` : ""),
      numbers: { actions: d.summary.actions, won_pct: d.summary.wonPct, shown: d.summary.shown, ...d.summary.byType },
    };
  },
  pagePath: (slug, d) => `/player/${slug}?season=${d.season.startYear}`,
};

const playerShotMap: VizSpec<PlayerShotMapData> = {
  id: "player-shot-map",
  entity: "player",
  title: "Player shot map",
  description:
    "Every shot a player took, where from, its xG and outcome, for a season or one match, down to a single shot.",
  params: [
    seasonParam,
    { name: "filter", description: "As the card's chips; they dim the other shots.", values: SHOT_FILTERS, default: "all" },
    matchParam,
    { name: "zone", description: "A zone row, pinned as tapping it does. Only zones he shot from.", values: SHOT_ZONES, default: "none" },
    { name: "outcome", description: "A legend entry, pinned. Only outcomes he has.", values: SHOT_OUTCOMES, default: "none" },
    { name: "dot_size", description: "The card's size toggle: xg sizes dots by xG, uniform draws them equal.", values: SHOT_DOT_SIZES, default: "xg" },
    { name: "shot", description: "ONE shot by its shot id, picked with its detail. /v1/options lists his shots.", default: "none" },
  ],
  load: (slug, p) =>
    loadPlayerShotMap(slug, { club: p.club, season: p.season, filter: p.filter, match: p.match, zone: p.zone, outcome: p.outcome, dot_size: p.dot_size, shot: p.shot }),
  summarize: (d) => {
    const sel = d.summary.selected;
    return {
      text:
        `${d.player.name}, ${whenOf(d)}: ${d.summary.shots} shots, ${d.summary.goals} goals, ${d.summary.onTarget} on target, ` +
        `${d.summary.xg} xG, ${d.summary.conversionPct}% converted.` +
        (sel ? ` Picked: ${sel.minute} ${sel.outcome}, ${sel.xg} xG, ${sel.situation}, ${sel.zone}.` : ""),
      numbers: { shots: d.summary.shots, goals: d.summary.goals, on_target: d.summary.onTarget, xg: d.summary.xg, conversion_pct: d.summary.conversionPct },
    };
  },
  pagePath: (slug, d) => `/player/${slug}?season=${d.season.startYear}`,
};

const playerSaveMap: VizSpec<PlayerSaveMapData> = {
  id: "player-save-map",
  entity: "player",
  title: "Goalkeeper save map",
  description: "Every shot on target a goalkeeper faced, saved or conceded, where it was taken from, sized by xG, for a season or one match, down to a single shot with its taker.",
  params: [
    seasonParam,
    { name: "filter", description: "As the card's chips; they dim the other shots.", values: SAVE_FILTERS, default: "all" },
    matchParam,
    { name: "zone", description: "A zone row, pinned as tapping it does. Only zones shots came from.", values: SAVE_ZONES, default: "none" },
    { name: "outcome", description: "A legend entry, pinned. Only outcomes he has.", values: SAVE_OUTCOMES, default: "none" },
    { name: "dot_size", description: "The card's size toggle: xg sizes dots by xG, uniform draws them equal.", values: SAVE_DOT_SIZES, default: "xg" },
    { name: "shot", description: "ONE shot he faced, by its shot id, picked with its detail. /v1/options lists them.", default: "none" },
  ],
  load: (slug, p) =>
    loadPlayerSaveMap(slug, { club: p.club, season: p.season, filter: p.filter, match: p.match, zone: p.zone, outcome: p.outcome, dot_size: p.dot_size, shot: p.shot }),
  summarize: (d) => {
    const s = d.summary;
    return {
      text: `${d.player.name}, ${whenOf({ filters: { match: String(d.filters.match) }, season: d.season, options: d.options })}: faced ${s.faced} shots on target, saved ${s.saves} (${s.savePct}%), conceded ${s.conceded}, ${s.xgFaced} xG faced, ${s.bigChancesSaved} big chances saved.${s.selected ? ` Picked: ${s.selected}.` : ""}`,
      numbers: { faced: s.faced, saves: s.saves, conceded: s.conceded, save_pct: s.savePct, xg_faced: s.xgFaced },
    };
  },
  pagePath: (slug, d) => `/player/${slug}?season=${d.season.startYear}`,
};

const matchPassNetwork: VizSpec<PassNetworkData> = {
  id: "match-pass-network",
  entity: "match",
  title: "Match pass network",
  description:
    "One team's passing in a match: each player at his average position, sized by passes, with a line for every pair that passed to each other. Thin out the pairs, focus one player and his partners, or pick one pair and its passes each way.",
  params: [
    { name: "side", description: "Which team, as the card's team toggle.", values: ["home", "away"], default: "home" },
    {
      name: "min_passes",
      description: "The card's Min passes steps: all, or one of the two steps it computes for that team in that match (see /v1/options; they differ per match and side).",
      default: "all",
    },
    { name: "player", description: "Focus one player and his partners, as tapping him does. By name, as /v1/options lists them (e.g. erling-haaland).", default: "none" },
    {
      name: "link",
      description: "One passing pair, as tapping it does: two players' names, comma-separated (e.g. rodri,erling-haaland). It must be drawn at this min_passes. Not with player.",
      default: "none",
    },
  ],
  load: (slug, p) => loadMatchPassNetwork(slug, { side: p.side, min_passes: p.min_passes, player: p.player, link: p.link }),
  summarize: (d) => {
    const s = d.summary;
    const extra = s.link
      ? ` Picked pair: ${s.link.forward}, ${s.link.back}.`
      : s.focus
        ? ` ${poss(s.focus.player)} partners: ${s.focus.partners.map((p) => `${p.name} (${p.to} to, ${p.from} back)`).join(", ")}.`
        : s.topPairs.length
          ? ` Busiest: ${s.topPairs.slice(0, 3).map((p) => `${p.pair} ${p.passes}`).join("; ")}.`
          : "";
    return {
      text: `${d.context[0]}: ${poss(s.team)} pass network, ${s.teamPasses} passes, ${s.pairsShown} pairs shown (min passes ${d.filters.min_passes}).${extra}`,
      numbers: { team_passes: s.teamPasses, pairs_shown: s.pairsShown },
    };
  },
  pagePath: (_slug, d) => `/match/${d.match.slug}`,
};

const matchAttackRoutes: VizSpec<AttackRoutesData> = {
  id: "match-attack-routes",
  entity: "match",
  title: "How they attacked",
  description:
    "Where each side's attacks came from in a match: down the left, the centre or the right into the final third, or the ball won up there, by attacks, shots or xG, each set against the side's season so far.",
  params: [
    { name: "metric", description: "As the card's metric chips.", values: ATTACK_METRICS, default: "attacks" },
    { name: "side", description: "Which side: the phone layout's tabs; on the wide card, the side a route spotlight applies to.", values: ["home", "away"], default: "home" },
    { name: "route", description: "Spotlight one route on that side, as tapping it does.", values: ATTACK_ROUTES, default: "none" },
  ],
  load: (slug, p) => loadMatchAttackRoutes(slug, { metric: p.metric, side: p.side, route: p.route }),
  summarize: (d) => {
    const s = d.summary;
    const parts = Object.entries(s.byRoute).map(([k, v]) => `${k} ${v.attacks} attacks (${v.byPass} by pass, ${v.byCarry} by carry), ${v.shots} shots, ${v.xg} xG`);
    return {
      text: `${d.context[0]}: how ${s.side} attacked. ${parts.join("; ")}. Set pieces: ${s.setPieces.shots} shots, ${s.setPieces.xg} xG.${s.spotlight ? ` Spotlight: ${s.spotlight}.` : ""}`,
      numbers: Object.fromEntries(Object.entries(s.byRoute).map(([k, v]) => [`${k}_${d.filters.metric}`, d.filters.metric === "xg" ? v.xg : v[d.filters.metric]])),
    };
  },
  pagePath: (_slug, d) => `/match/${d.match.slug}`,
};

const matchZoneDominance: VizSpec<ZoneDominanceData> = {
  id: "match-zone-dominance",
  entity: "match",
  title: "Zone dominance",
  description:
    "Who controlled which part of the pitch in a match: nine zones coloured by each side's share of the on-ball actions, or where each side won the ball back, or one side's own touches, for the whole match, a half, or while the score was level or one side led. Keepers left out.",
  params: [
    { name: "view", description: "As the card's view tabs: control (who had the ball), regains (where they won it back), home / away (that side's touches).", values: ZONE_VIEWS, default: "control" },
    { name: "filter", description: "As the card's time chips. The game-state chips exist only when that state lasted a minute or more (see /v1/options).", values: ZONE_FILTERS, default: "all" },
    { name: "zone", description: "Spotlight one of the nine zones, as tapping it does, named in the home side's direction of play.", values: DOMINANCE_ZONES, default: "none" },
  ],
  load: (slug, p) => loadMatchZoneDominance(slug, { view: p.view, filter: p.filter, zone: p.zone }),
  summarize: (d) => {
    const s = d.summary;
    const z = s.zone;
    return {
      text:
        `${d.context[0]}: zone dominance (${d.filters.view}, ${d.filters.filter}).` +
        (s.fieldTiltHomePct != null ? ` Home side's share of touches in the two final thirds: ${s.fieldTiltHomePct}%.` : "") +
        ` On-ball actions ${s.totals.homeOnBall} to ${s.totals.awayOnBall}, regains ${s.totals.homeRegains} to ${s.totals.awayRegains}.` +
        (z ? ` Zone ${z.zone}: ${z.homeOnBall} to ${z.awayOnBall} on the ball, ${z.homeRegains} to ${z.awayRegains} won back.` : ""),
      numbers: { field_tilt_home_pct: s.fieldTiltHomePct ?? 0, ...s.totals },
    };
  },
  pagePath: (_slug, d) => `/match/${d.match.slug}`,
};

const matchShotMap: VizSpec<MatchShotMapData> = {
  id: "match-shot-map",
  entity: "match",
  title: "Match shot map",
  description: "Every shot in a match, both sides on one goal, sized by xG and marked by outcome, down to a single shot with its taker, minute and xG.",
  params: [
    { name: "team", description: "As the card's team chips.", values: MATCH_SHOT_TEAMS, default: "all" },
    { name: "outcome", description: "A legend entry, pinned. Only outcomes that team has (see /v1/options).", values: MATCH_SHOT_OUTCOMES, default: "none" },
    { name: "dot_size", description: "The card's size toggle: xg sizes dots by xG, uniform draws them equal.", values: MATCH_SHOT_DOT_SIZES, default: "xg" },
    { name: "shot", description: "ONE shot by its shot id, picked with its detail. /v1/options lists the match's shots.", default: "none" },
  ],
  load: (slug, p) => loadMatchShotMap(slug, { team: p.team, outcome: p.outcome, dot_size: p.dot_size, shot: p.shot }),
  summarize: (d) => {
    const { home, away, selected } = d.summary;
    return {
      text:
        `${d.context[0]}: ${home.team} ${home.shots} shots (${home.onTarget} on target, ${home.xg} xG), ${away.team} ${away.shots} shots (${away.onTarget} on target, ${away.xg} xG).` +
        (selected ? ` Picked: ${selected.player ?? selected.team} ${selected.minute}, ${selected.outcome}, ${selected.xg} xG, ${selected.situation}.` : ""),
      numbers: { home_shots: home.shots, home_xg: home.xg, away_shots: away.shots, away_xg: away.xg },
    };
  },
  pagePath: (_slug, d) => `/match/${d.match.slug}`,
};

const matchPlayerScatter: VizSpec<ScatterData> = {
  id: "match-player-scatter",
  entity: "match",
  title: "Match player comparison",
  description: "Every player in a match on two stats at once, sized by minutes, with a story preset (who made the play, who carried the goal threat...) or any two of nine stats, down to one player picked.",
  params: [
    { name: "preset", description: "As the card's story chips; each sets both axes.", values: SCATTER_PRESETS, default: "creativity" },
    { name: "x", description: "The x axis, as the card's picker (overrides the preset's).", values: SCATTER_STATS, default: "the preset's" },
    { name: "y", description: "The y axis, as the card's picker (overrides the preset's).", values: SCATTER_STATS, default: "the preset's" },
    { name: "team", description: "As the card's team chips.", values: SCATTER_TEAMS, default: "all" },
    { name: "player", description: "Pick one player, as tapping his dot does. By name (see /v1/options); he must be in the chosen team.", default: "none" },
  ],
  load: (slug, p) => loadMatchPlayerScatter(slug, { preset: p.preset, x: p.x, y: p.y, team: p.team, player: p.player }),
  summarize: (d) => {
    const s = d.summary;
    const lead = s.leaders.map((l) => `${l.stat}: ${l.top.map((t) => `${t.name} ${t.value}`).join(", ")}`).join("; ");
    return {
      text:
        `${d.context[0]}: players on ${d.filters.x} against ${d.filters.y}${d.filters.team === "all" ? "" : ` (${d.filters.team})`}. Leaders, ${lead}.` +
        (s.picked ? ` Picked: ${s.picked.name}, ${s.picked[d.filters.x]} ${d.filters.x}, ${s.picked[d.filters.y]} ${d.filters.y} in ${s.picked.minutes_played} minutes.` : ""),
      numbers: {},
    };
  },
  pagePath: (_slug, d) => `/match/${d.match.slug}`,
};

const matchKeyEvents: VizSpec<KeyEventsData> = {
  id: "match-key-events",
  entity: "match",
  title: "Match key events",
  description: "Every goal, card and substitution in a match, minute by minute, on one timeline for both sides.",
  params: [{ name: "filter", description: "As the card's chips; only kinds that happened.", values: KEY_EVENT_FILTERS, default: "all" }],
  load: (slug, p) => loadMatchKeyEvents(slug, { filter: p.filter }),
  summarize: (d) => ({ text: `${d.context[0]}: ${d.summary.lines.join("; ")}.`, numbers: { events: d.summary.lines.length } }),
  pagePath: (_slug, d) => `/match/${d.match.slug}`,
};

const matchLineups: VizSpec<LineupsData> = {
  id: "match-lineups",
  entity: "match",
  title: "Match lineups",
  description: "Both starting XIs on one pitch in their formations, with goals, cards and substitutions marked, down to one player picked with his match.",
  params: [
    { name: "player", description: "Pick one player, as tapping him does: a starter, or a substitute who came on. By name (see /v1/options).", default: "none" },
  ],
  load: (slug, p) => loadMatchLineups(slug, { player: p.player }),
  summarize: (d) => {
    const s = d.summary;
    return {
      text: `${d.context[0]}: lineups, ${s.formations.home ?? "?"} against ${s.formations.away ?? "?"}.${s.picked ? ` Picked: ${s.picked.name} (${s.picked.team}), ${s.picked.detail.join(", ")}.` : ""}`,
      numbers: {},
    };
  },
  pagePath: (_slug, d) => `/match/${d.match.slug}`,
};

const plain = <T extends { summary: { text: string }; match: { slug: string } }>(
  id: string, title: string, description: string, load: VizSpec<T>["load"], params: VizParamDoc[] = [],
): VizSpec<T> => ({
  id, entity: "match", title, description, params, load,
  summarize: (d) => ({ text: d.summary.text, numbers: {} }),
  pagePath: (_slug, d) => `/match/${d.match.slug}`,
});
const matchHeader = plain<HeaderData>("match-header", "Match header", "The match's score header: both teams, the score, the scorers, kickoff and venue.", (slug) => loadMatchHeader(slug));
const matchExpectedGoals = plain<ExpectedGoalsData>("match-expected-goals", "Match expected goals", "Both sides' xG, goals against xG, and the quality of their chances.", (slug) => loadMatchExpectedGoals(slug));
const matchMomentum = plain<MomentumData>(
  "match-momentum",
  "Match momentum",
  "The match's momentum as a territory tide, minute by minute, with the goals marked. The embed plays; the image is the whole match at rest.",
  (slug) => loadMatchMomentum(slug),
);
const matchStats = plain<StatsData>(
  "match-stats",
  "Match team stats",
  "Both teams' stats side by side as bars: possession, shots, passes and more.",
  (slug, p) => loadMatchStats(slug, { rows: p.rows }),
  [{ name: "rows", description: "summary is the Summary tab's six stats, all the Stats tab's full set.", values: STATS_ROWS, default: "all" }],
);

const teamPressingZones: VizSpec<PressingZonesData> = {
  id: "team-pressing-zones",
  entity: "team",
  title: "Team pressing zones",
  description:
    "Where a club wins the ball back over a season: tackles, interceptions and recoveries on a 9 x 6 grid, against the league average on every cell, by third, down to one zone.",
  params: [
    seasonParamDoc,
    { name: "type", description: "As the card's action chips.", values: PRESSING_TYPES, default: "all" },
    { name: "mode", description: "team shows the club's own counts, diff each cell against the league average.", values: PRESSING_MODES, default: "team" },
    { name: "third", description: "As the card's third bars: narrows the busiest-zones list to one third.", values: PRESSING_THIRDS, default: "none" },
    { name: "zone", description: "One cell, picked as clicking it does: the zone name plus its column within the third, deepest first (e.g. final-third-left-wing-3). /v1/options lists all 54.", default: "none" },
  ],
  load: (slug, p) => loadTeamPressingZones(slug, { season: p.season, type: p.type, mode: p.mode, third: p.third, zone: p.zone }),
  summarize: (d) => {
    const s = d.summary;
    return {
      text:
        `${d.context.join(", ")}: ${s.actions} ${d.filters.type === "all" ? "ball-winning actions" : `${d.filters.type}s`}` +
        `${s.pressHeightM != null ? `, average height ${s.pressHeightM} m` : ""}. By third: ${s.thirds.map((x) => `${x.third} ${x.actions}`).join(", ")}.` +
        (s.zone ? ` Zone ${s.zone.zone}: ${s.zone.team} against a league average of ${s.zone.league}.` : ""),
      numbers: { actions: s.actions, press_height_m: s.pressHeightM ?? 0 },
    };
  },
  pagePath: (slug, d) => `/team/${slug}?season=${d.season.startYear}`,
};

const clubParam = (what: string): VizParamDoc => ({
  name: "club",
  description: `${what}, as tapping its row does. By team slug (see /v1/options).`,
  default: "none",
});

const teamPressingBoard: VizSpec<PressingBoardData> = {
  id: "team-pressing-board",
  entity: "team",
  title: "Team pressing board",
  description: "Every club in the division on how hard it presses (PPDA) and how high (press height), with this club highlighted.",
  params: [
    seasonParamDoc,
    { name: "metric", description: "As the card's toggle: ppda (lower is more intense) or height.", values: PRESSING_METRICS, default: "ppda" },
    clubParam("Spotlight another club"),
  ],
  load: (slug, p) => loadTeamPressingBoard(slug, { season: p.season, metric: p.metric, club: p.club }),
  summarize: (d) => {
    const f = d.summary.focus;
    const c = d.summary.club;
    const line = (r: PressingBoardRow) =>
      `${r.name} PPDA ${r.ppda.toFixed(1)} (${ordinal(r.ppda_rank)} most intense), press height ${r.press_height?.toFixed(1) ?? "?"} m${r.height_rank != null ? ` (${ordinal(r.height_rank)} highest)` : ""}`;
    return { text: `${d.context.join(", ")}: ${f ? line(f) : ""}.${c ? ` ${line(c)}.` : ""}`, numbers: (f ? { ppda: f.ppda, ppda_rank: f.ppda_rank } : {}) as Record<string, number> };
  },
  pagePath: (slug, d) => `/team/${slug}?season=${d.season.startYear}`,
};

const teamFoulBoard: VizSpec<FoulBoardData> = {
  id: "team-foul-board",
  entity: "team",
  title: "Team foul DNA",
  description: "Every club in the division on how often it fouls and how high up the pitch, in four quadrants (aggressive, clean, physical, passive), with this club highlighted.",
  params: [
    seasonParamDoc,
    { name: "quadrant", description: "As the card's quadrant chips.", values: FOUL_QUADRANTS, default: "none" },
    clubParam("Pick a club"),
  ],
  load: (slug, p) => loadTeamFoulBoard(slug, { season: p.season, quadrant: p.quadrant, club: p.club }),
  summarize: (d) => {
    const f = d.summary.focus;
    const c = d.summary.club;
    const line = (r: FoulBoardRow) => `${r.name} ${r.fouls_per_match.toFixed(1)} fouls a match (${ordinal(r.fouls_rank)} most), ${r.foul_height.toFixed(1)} m up the pitch (${ordinal(r.height_rank)} highest)`;
    return { text: `${d.context.join(", ")}: ${f ? line(f) : ""}.${c ? ` ${line(c)}.` : ""}`, numbers: (f ? { fouls_per_match: f.fouls_per_match } : {}) as Record<string, number> };
  },
  pagePath: (slug, d) => `/team/${slug}?season=${d.season.startYear}`,
};

const teamPassNetwork: VizSpec<TeamPassNetworkData> = {
  id: "team-pass-network",
  entity: "team",
  title: "Team pass network",
  description: "A club's passing over a season: each player at his average position, a line for every pair that passed to each other, with a ledger of the strongest pairs, or one player's partners given and received.",
  params: [
    seasonParamDoc,
    { name: "min_passes", description: "The card's Min passes steps: all, or the round numbers it takes from this network's strongest pair (see /v1/options; they differ per club and season).", default: "all" },
    { name: "direction", description: "Which way a link is read, as the card's toggle.", values: NETWORK_DIRECTIONS, default: "both" },
    { name: "player", description: "Focus one player, as tapping him does. By name (see /v1/options).", default: "none" },
  ],
  load: (slug, p) => loadTeamPassNetwork(slug, { season: p.season, min_passes: p.min_passes, direction: p.direction, player: p.player }),
  summarize: (d) => {
    const s = d.summary;
    return {
      text:
        `${d.context.join(", ")}: pass network.` +
        (s.focus
          ? ` ${poss(s.focus.player)} partners: ${s.focus.partners.map((p) => `${p.name} (${p.given} given, ${p.received} received)`).join(", ")}.`
          : ` Strongest pairs: ${s.topPairs.map((p) => `${p.pair} ${p.passes}`).join("; ")}.`),
      numbers: {},
    };
  },
  pagePath: (slug, d) => `/team/${slug}?season=${d.season.startYear}`,
};

const teamChanceCreation: VizSpec<ChanceCreationData> = {
  id: "team-chance-creation",
  entity: "team",
  title: "Team chance creation",
  description: "Where a club's chances are made over a season: every key pass by where it was played, open play or set piece, by channel and creator, down to one key pass with the shot it made.",
  params: [
    seasonParamDoc,
    { name: "type", description: "As the card's chips: all, open (open play), set (set pieces).", values: CHANCE_TYPES, default: "all" },
    { name: "view", description: "zones (the grid heat) or dots (every key pass).", values: CHANCE_VIEWS, default: "zones" },
    { name: "lane", description: "As the card's channel bars.", values: CHANCE_LANES, default: "none" },
    { name: "zone", description: "One grid cell, as tapping it does. Only cells with chances (see /v1/options).", values: CHANCE_ZONES, default: "none" },
    { name: "creator", description: "One creator, as tapping him in the list does. By name (see /v1/options).", default: "none" },
    { name: "chance", description: "ONE key pass, as tapping it in the dots view does: <match slug>/<minute>/<creator> (see /v1/options). Opens the dots view.", default: "none" },
  ],
  load: (slug, p) =>
    loadTeamChanceCreation(slug, { season: p.season, type: p.type, view: p.view, lane: p.lane, zone: p.zone, creator: p.creator, chance: p.chance }),
  summarize: (d) => {
    const s = d.summary;
    return {
      text: `${d.context.join(", ")}: ${s.chances} chances (of ${s.ofSeason} this season), ${s.goals} goals, ${s.xg} xG.${s.picked ? ` Picked: ${s.picked}.` : ""}`,
      numbers: { chances: s.chances, goals: s.goals, xg: s.xg },
    };
  },
  pagePath: (slug, d) => `/team/${slug}?season=${d.season.startYear}`,
};

const teamGoalTiming: VizSpec<GoalTimingData> = {
  id: "team-goal-timing",
  entity: "team",
  title: "Team goal timing",
  description: "When a club scores and concedes over a season, in fifteen-minute bands and on a timeline of every goal, down to one goal with its scorer.",
  params: [
    seasonParamDoc,
    { name: "view", description: "both, for (scored) or against (conceded), as the card's toggle.", values: GOAL_VIEWS, default: "both" },
    { name: "band", description: "One band, as the card's band chips.", values: GOAL_BANDS, default: "0-15" },
    { name: "goal", description: "ONE goal, as tapping it on the timeline does: <match slug>/<minute> (see /v1/options). Selects its band.", default: "none" },
  ],
  load: (slug, p) => loadTeamGoalTiming(slug, { season: p.season, view: p.view, band: p.band, goal: p.goal }),
  summarize: (d) => {
    const s = d.summary;
    return {
      text:
        `${d.context.join(", ")}: ${s.scored} scored, ${s.conceded} conceded.` +
        (s.band
          ? ` ${s.band.label} min: ${s.band.scored} scored, ${s.band.conceded} conceded.`
          : s.busiest
            ? ` Busiest window${d.filters.view === "for" ? " for scoring" : d.filters.view === "against" ? " for conceding" : ""}: ${s.busiest.label} min, ${s.busiest.goals} goals.`
            : "") +
        (s.goal ? ` Picked: ${s.goal}.` : ""),
      numbers: { scored: s.scored, conceded: s.conceded },
    };
  },
  pagePath: (slug, d) => `/team/${slug}?season=${d.season.startYear}`,
};

const teamCard = <T extends { summary: { text: string }; season: { startYear: number } }>(
  id: string, title: string, description: string, params: VizParamDoc[], load: VizSpec<T>["load"],
): VizSpec<T> => ({
  id, entity: "team", title, description, params: [seasonParamDoc, ...params], load,
  summarize: (d) => ({ text: d.summary.text, numbers: {} }),
  pagePath: (slug, d) => `/team/${slug}?season=${d.season.startYear}`,
});
const teamTrajectory = teamCard<TrajectoryData>(
  "team-season-trajectory", "Team season trajectory",
  "A club's season as it unfolded: its league position (race) or points (pace) after every game against its nearest rivals, with a card for each match.",
  [
    { name: "view", description: "race (position) or pace (points), as the card's toggle.", values: TRAJECTORY_VIEWS, default: "race" },
    { name: "club", description: "Pin a rival's line, as tapping it does. By team slug (see /v1/options).", default: "none" },
    { name: "game", description: "Select one match card, by gameweek (see /v1/options).", default: "the latest" },
  ],
  (slug, p) => loadTeamTrajectory(slug, { season: p.season, view: p.view, club: p.club, game: p.game }),
);
const teamStandings = teamCard<TeamStandingsData>(
  "team-standings", "Team standings", "The league table with this club highlighted, in full, by form, or only the clubs around it.",
  [
    { name: "view", description: "full, form or near (the clubs around this one), as the card's tabs.", values: STANDINGS_VIEWS, default: "full" },
    { name: "club", description: "Expand one club's row, as tapping it does. By name slug (see /v1/options).", default: "none" },
  ],
  (slug, p) => loadTeamStandings(slug, { season: p.season, view: p.view, club: p.club }),
);
const teamFixtures = teamCard<FixturesData>(
  "team-fixtures", "Team fixtures", "A club's season fixture by fixture, results and what is to come, home or away, with a match's goals and stats when expanded.",
  [
    { name: "venue", description: "As the card's venue chips.", values: FIXTURE_VENUES, default: "all" },
    { name: "view", description: "all, results or upcoming, as the card's tabs.", values: FIXTURE_VIEWS, default: "all" },
    { name: "match", description: "Expand one fixture, as tapping it does. By match slug (see /v1/options).", default: "none" },
  ],
  (slug, p) => loadTeamFixtures(slug, { season: p.season, venue: p.venue, view: p.view, match: p.match }),
);
const teamSquad = teamCard<SquadData>(
  "team-squad", "Team squad", "A club's squad with appearances, minutes, goals and assists.",
  [{ name: "sort", description: "As the card's sort control.", values: SQUAD_SORTS, default: "apps" }],
  (slug, p) => loadTeamSquad(slug, { season: p.season, sort: p.sort }),
);
const teamHeader = teamCard<TeamHeaderData>(
  "team-header", "Team header", "A club's header: crest, league position, form and season record.", [],
  (slug, p) => loadTeamHeader(slug, { season: p.season }),
);
const teamFormation = teamCard<FormationData>(
  "team-formation", "Team formation", "A club's formation and starting XI from its latest match.", [],
  (slug, p) => loadTeamFormation(slug, { season: p.season }),
);

const playerFpl: VizSpec<PlayerFplData> = {
  id: "player-fpl",
  entity: "player",
  title: "Player FPL card",
  description:
    "A Premier League player's Fantasy Premier League card, as on his Flickstat page: price, ownership, form and points, availability and news, set-piece duties, the next five fixtures with difficulty, the season's underlying numbers for his position, DefCon payouts and gameweek-by-gameweek form.",
  params: [
    { name: "season", description: "Season start year. The full card is the season under way; FPL publishes past seasons as one summary row.", default: "the season under way" },
  ],
  load: (slug, p) => loadPlayerFpl(slug, { season: p.season }),
  summarize: (d) => d.summary,
  pagePath: (slug, d) => `/player/${slug}?season=${d.season.startYear}`,
};

const fplPriceBoard: VizSpec<FplPriceBoardData> = {
  id: "fpl-price-board",
  entity: "league",
  title: "FPL price board",
  description:
    "Every Premier League player's progress towards the next FPL price change, sorted by how likely it is, as on Flickstat's price tracker: who is set to rise or fall tonight, who is locked, by position and club.",
  params: [
    { name: "direction", description: "As the board's chips.", values: PRICE_DIRECTIONS, default: "all" },
    { name: "likely", description: "Only players very likely or set to change.", values: ["on", "off"], default: "off" },
    { name: "locked", description: "Only players whose price is locked until a deadline.", values: ["on", "off"], default: "off" },
    { name: "position", description: "As the board's position filter.", values: PRICE_POSITIONS, default: "every position" },
    { name: "club", description: "A club's FPL short name, e.g. ARS (see /v1/options).", default: "every club" },
    { name: "search", description: "A player's name, as the board's search box.", default: "none" },
    { name: "show", description: "Rows shown, in the board's batches of 30 (its show-more button).", default: "30" },
  ],
  load: (slug, p) => loadFplPriceBoard(slug, { direction: p.direction, likely: p.likely, locked: p.locked, position: p.position, club: p.club, search: p.search, show: p.show }),
  summarize: (d) => d.summary,
  pagePath: () => "/fantasy/fpl-price-changes",
};

/* One club per player card (lib/viz/player-club.ts): every player card takes
   `club`, and names the club in its summary. Added here once so the five
   cards cannot drift apart. */
const clubParamDoc: VizParamDoc = {
  name: "club",
  description:
    "One club only. A player who changed club this season gets his current club by default; give an earlier club (a slug from /v1/options, e.g. crystal-palace) for his matches there. Never mixes two clubs.",
  default: "his current club",
};
function withClub<T extends { player: { name: string; team: string | null }; clubNote: string | null }>(spec: VizSpec<T>): VizSpec<T> {
  const params = [...spec.params];
  const at = params.findIndex((x) => x.name === "season");
  params.splice(at + 1, 0, clubParamDoc);
  return {
    ...spec,
    params,
    summarize: (d) => {
      const s = spec.summarize(d);
      const named = d.player.team && s.text.startsWith(d.player.name) ? `${d.player.name} (${d.player.team})${s.text.slice(d.player.name.length)}` : s.text;
      return { ...s, text: d.clubNote ? `${named} ${d.clubNote}` : named };
    },
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const VIZ_REGISTRY: Record<string, VizSpec<any>> = {
  [playerHeatmap.id]: withClub(playerHeatmap),
  [playerPassMap.id]: withClub(playerPassMap),
  [playerDefensiveMap.id]: withClub(playerDefensiveMap),
  [playerShotMap.id]: withClub(playerShotMap),
  [playerSaveMap.id]: withClub(playerSaveMap),
  [playerFpl.id]: playerFpl,
  [fplPriceBoard.id]: fplPriceBoard,
  [matchPassNetwork.id]: matchPassNetwork,
  [matchAttackRoutes.id]: matchAttackRoutes,
  [matchZoneDominance.id]: matchZoneDominance,
  [matchShotMap.id]: matchShotMap,
  [matchPlayerScatter.id]: matchPlayerScatter,
  [matchKeyEvents.id]: matchKeyEvents,
  [matchLineups.id]: matchLineups,
  [matchHeader.id]: matchHeader,
  [matchExpectedGoals.id]: matchExpectedGoals,
  [matchMomentum.id]: matchMomentum,
  [matchStats.id]: matchStats,
  [teamPressingZones.id]: teamPressingZones,
  [teamPressingBoard.id]: teamPressingBoard,
  [teamFoulBoard.id]: teamFoulBoard,
  [teamPassNetwork.id]: teamPassNetwork,
  [teamChanceCreation.id]: teamChanceCreation,
  [teamGoalTiming.id]: teamGoalTiming,
  [teamTrajectory.id]: teamTrajectory,
  [teamStandings.id]: teamStandings,
  [teamFixtures.id]: teamFixtures,
  [teamSquad.id]: teamSquad,
  [teamHeader.id]: teamHeader,
  [teamFormation.id]: teamFormation,
};

export function getViz(id: string): VizSpec<unknown> | null {
  return VIZ_REGISTRY[id] ?? null;
}

/** The request's params, filtered to the ones the card declares, in the
 *  card's order. Used for URLs and the render cache key, so the same
 *  request always produces the same URL. */
export function cleanParams(spec: VizSpec<unknown>, raw: URLSearchParams | Record<string, string | undefined>): Record<string, string> {
  const get = (k: string) => (raw instanceof URLSearchParams ? raw.get(k) ?? undefined : raw[k]);
  const out: Record<string, string> = {};
  for (const p of spec.params) {
    const v = get(p.name);
    if (v !== undefined && v !== "") out[p.name] = v;
  }
  return out;
}

export function vizLinks(spec: VizSpec<unknown>, slug: string, params: Record<string, string>, pagePath: string) {
  const qs = new URLSearchParams(params).toString();
  const q = qs ? `?${qs}` : "";
  return {
    image_url: `${API_ORIGIN}/v1/${spec.id}/${slug}.png${q}`,
    embed_url: `${SITE_ORIGIN}/embed/${spec.id}/${slug}${q}`,
    page_url: `${SITE_ORIGIN}${pagePath}${pagePath.includes("?") ? "&" : "?"}utm_source=flickstat-api&utm_medium=${spec.id}`,
  };
}
