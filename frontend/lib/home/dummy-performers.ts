/**
 * Sample "This Week's Top Performers" cards for the four top-5 leagues whose
 * data isn't ingested yet (La Liga, Bundesliga, Serie A, Ligue 1).
 *
 * These are PLACEHOLDERS so the home-page league filter stays populated when a
 * user switches leagues before real coverage lands — recognisable players +
 * club colours + plausible weekly numbers + real-looking event maps. They are
 * intentionally NOT wired to player pages (the filter renders them inert) and
 * the section header flags them as "Sample data". When a league's real
 * gameweek RPCs come online, drop its entry here and feed live cards instead.
 *
 * Shapes match exactly what <StatCard> consumes, so no bespoke rendering path
 * is needed — the same component draws live and sample cards identically.
 */

import type {
  GameweekLeaderBase,
  GameweekTopShooter,
  GameweekTopCreator,
  GameweekTopDribbler,
  GameweekTopGoalkeeper,
  GameweekTopDefender,
  PassEvent,
  TouchEvent,
  DefensiveAction,
} from "@/types/player";
import type { Shot } from "@/types/feed";
import type {
  StatCardVariant,
  StatCardPlayer,
  StatCardVizPayload,
} from "@/components/home/stat-card";
import type { LeagueId } from "@/lib/constants/leagues";

export interface DummyPerformerCard {
  variant: StatCardVariant;
  player: StatCardPlayer;
  viz: StatCardVizPayload;
}

/* ── Shared sample event maps (coords are league-agnostic; each card recolours
      them with its club colour, so one set reads differently per team). ── */

const shot = (x: number, y: number, result: string): Shot => ({
  x,
  y,
  xg: 0.2,
  result,
  situation: "OpenPlay",
  shot_type: "RightFoot",
  last_action: null,
  minute: 0,
  player_id_us: "",
  home_team: "",
  away_team: "",
  match_date: "",
});

const SAMPLE_SHOTS: Shot[] = [
  shot(0.92, 0.47, "Goal"),
  shot(0.88, 0.54, "Goal"),
  shot(0.85, 0.5, "Goal"),
  shot(0.9, 0.43, "SavedShot"),
  shot(0.8, 0.6, "MissedShots"),
  shot(0.83, 0.63, "BlockedShot"),
  shot(0.78, 0.45, "MissedShots"),
  shot(0.86, 0.57, "SavedShot"),
];

const pass = (x: number, y: number, ex: number, ey: number): PassEvent => ({
  x,
  y,
  end_x: ex,
  end_y: ey,
  minute: 0,
  outcome: "Successful",
  is_key_pass: true,
  is_progressive: true,
  home_team: "",
  away_team: "",
  match_date: "",
});

const SAMPLE_PASSES: PassEvent[] = [
  pass(60, 58, 86, 52),
  pass(55, 40, 84, 46),
  pass(70, 68, 90, 58),
  pass(64, 30, 88, 44),
  pass(58, 50, 82, 50),
  pass(72, 44, 91, 49),
];

const takeOn = (x: number, y: number, outcome: string): TouchEvent => ({
  x,
  y,
  event_type: "TakeOn",
  outcome,
  minute: 0,
  is_key_pass: null,
  is_progressive: null,
});

const SAMPLE_TAKEONS: TouchEvent[] = [
  takeOn(70, 55, "Successful"),
  takeOn(78, 48, "Successful"),
  takeOn(64, 62, "Successful"),
  takeOn(82, 40, "Successful"),
  takeOn(74, 58, "Unsuccessful"),
  takeOn(68, 45, "Successful"),
  takeOn(80, 52, "Successful"),
];

const save = (y: number): TouchEvent => ({
  x: 0,
  y,
  event_type: "Save",
  outcome: "Successful",
  minute: 0,
  is_key_pass: null,
  is_progressive: null,
});

const SAMPLE_SAVES: TouchEvent[] = [
  save(44),
  save(48),
  save(50),
  save(52),
  save(46),
  save(54),
  save(56),
];

const def = (
  x: number,
  y: number,
  event_type: string,
  outcome = "Successful",
): DefensiveAction => ({
  x,
  y,
  event_type,
  outcome,
  minute: 0,
  home_team: "",
  away_team: "",
  match_date: "",
});

const SAMPLE_DEF: DefensiveAction[] = [
  def(30, 50, "Tackle"),
  def(25, 40, "Interception"),
  def(35, 60, "BallRecovery"),
  def(28, 55, "Aerial"),
  def(22, 45, "Clearance"),
  def(32, 48, "Tackle"),
  def(26, 62, "Interception"),
  def(38, 52, "BallRecovery"),
  def(24, 58, "Tackle", "Unsuccessful"),
];

/* ── Card builders ── */

function base(o: {
  name: string;
  team_name: string;
  position: string;
  colour_primary: string;
}): GameweekLeaderBase {
  return {
    lens_player_id: `sample-${o.name.toLowerCase().replace(/\s+/g, "-")}`,
    name: o.name,
    normalized_name: o.name.toLowerCase().replace(/\s+/g, "-"),
    position: o.position,
    photo_url: null,
    player_id_us: null,
    player_id_ws: null,
    team_name: o.team_name,
    badge_url: null,
    colour_primary: o.colour_primary,
    colour_secondary: null,
    market_value_tm: null,
    match_home: null,
    match_away: null,
    match_date: null,
    match_count: 1,
    window_start: "",
    window_end: "",
  };
}

interface Base {
  name: string;
  team_name: string;
  position: string;
  colour_primary: string;
}

const shooter = (b: Base, goals: number, shots: number): DummyPerformerCard => ({
  variant: "golden-boot",
  player: { ...base(b), goals, shots } satisfies GameweekTopShooter as StatCardPlayer,
  viz: { shots: SAMPLE_SHOTS },
});

const creator = (b: Base, key_passes: number): DummyPerformerCard => ({
  variant: "creative-king",
  player: { ...base(b), key_passes } satisfies GameweekTopCreator as StatCardPlayer,
  viz: { keyPasses: SAMPLE_PASSES },
});

const dribbler = (
  b: Base,
  successful: number,
  attempted: number,
): DummyPerformerCard => ({
  variant: "dribble-king",
  player: {
    ...base(b),
    dribbles_successful: successful,
    dribbles_attempted: attempted,
    dribbles_success_pct: Math.round((successful / attempted) * 100),
  } satisfies GameweekTopDribbler as StatCardPlayer,
  viz: { takeOns: SAMPLE_TAKEONS },
});

const keeper = (b: Base, saves: number): DummyPerformerCard => ({
  variant: "save-king",
  player: { ...base(b), saves } satisfies GameweekTopGoalkeeper as StatCardPlayer,
  viz: { saves: SAMPLE_SAVES },
});

const defender = (
  b: Base,
  actions: number,
  tackles: number,
  interceptions: number,
): DummyPerformerCard => ({
  variant: "defensive-workhorse",
  player: {
    ...base(b),
    def_actions_total: actions,
    tackles,
    interceptions,
  } satisfies GameweekTopDefender as StatCardPlayer,
  viz: { defensiveActions: SAMPLE_DEF },
});

/* ── Per-league sample line-ups (one card per variant) ── */

const LA_LIGA: DummyPerformerCard[] = [
  shooter({ name: "Robert Lewandowski", team_name: "Barcelona", position: "Forward", colour_primary: "#A50044" }, 3, 9),
  creator({ name: "Isco", team_name: "Real Betis", position: "Midfielder", colour_primary: "#009B48" }, 6),
  dribbler({ name: "Vinícius Júnior", team_name: "Real Madrid", position: "Forward", colour_primary: "#1D3D8F" }, 12, 18),
  keeper({ name: "Unai Simón", team_name: "Athletic Club", position: "Goalkeeper", colour_primary: "#EE2523" }, 7),
  defender({ name: "Pau Cubarsí", team_name: "Barcelona", position: "Defender", colour_primary: "#A50044" }, 24, 6, 5),
];

const BUNDESLIGA: DummyPerformerCard[] = [
  shooter({ name: "Harry Kane", team_name: "Bayern München", position: "Forward", colour_primary: "#DC052D" }, 4, 11),
  creator({ name: "Xavi Simons", team_name: "RB Leipzig", position: "Midfielder", colour_primary: "#DD0741" }, 7),
  dribbler({ name: "Jamal Musiala", team_name: "Bayern München", position: "Forward", colour_primary: "#DC052D" }, 11, 16),
  keeper({ name: "Gregor Kobel", team_name: "Borussia Dortmund", position: "Goalkeeper", colour_primary: "#F5C518" }, 8),
  defender({ name: "Nico Schlotterbeck", team_name: "Borussia Dortmund", position: "Defender", colour_primary: "#F5C518" }, 22, 5, 6),
];

const SERIE_A: DummyPerformerCard[] = [
  shooter({ name: "Lautaro Martínez", team_name: "Inter", position: "Forward", colour_primary: "#0068A8" }, 3, 10),
  creator({ name: "Christian Pulisic", team_name: "AC Milan", position: "Midfielder", colour_primary: "#FB090B" }, 7),
  dribbler({ name: "Ademola Lookman", team_name: "Atalanta", position: "Forward", colour_primary: "#1E71B8" }, 13, 19),
  keeper({ name: "Mike Maignan", team_name: "AC Milan", position: "Goalkeeper", colour_primary: "#FB090B" }, 7),
  defender({ name: "Alessandro Bastoni", team_name: "Inter", position: "Defender", colour_primary: "#0068A8" }, 21, 4, 7),
];

const LIGUE_1: DummyPerformerCard[] = [
  shooter({ name: "Mason Greenwood", team_name: "Marseille", position: "Forward", colour_primary: "#2FAEE0" }, 4, 10),
  creator({ name: "Ousmane Dembélé", team_name: "Paris Saint-Germain", position: "Forward", colour_primary: "#DA1A32" }, 7),
  dribbler({ name: "Bradley Barcola", team_name: "Paris Saint-Germain", position: "Forward", colour_primary: "#DA1A32" }, 12, 17),
  keeper({ name: "Lucas Chevalier", team_name: "Lille", position: "Goalkeeper", colour_primary: "#E01E13" }, 8),
  defender({ name: "Facundo Medina", team_name: "Lens", position: "Defender", colour_primary: "#F5C518" }, 20, 6, 5),
];

/**
 * Sample cards keyed by league. Premier League is intentionally absent — it has
 * live data and is rendered from the real gameweek RPCs, not from here.
 */
export const DUMMY_PERFORMERS: Partial<Record<LeagueId, DummyPerformerCard[]>> = {
  "la-liga": LA_LIGA,
  bundesliga: BUNDESLIGA,
  "serie-a": SERIE_A,
  "ligue-1": LIGUE_1,
};
