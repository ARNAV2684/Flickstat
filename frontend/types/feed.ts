import type { PlayerWithStats } from "./player";
import type { Match } from "./match";

export type CardType =
  | "stat-spark"
  | "shot-map"
  | "h2h"
  | "did-you-know"
  | "match-result";

export interface StatSparkCard {
  type: "stat-spark";
  player: PlayerWithStats;
  stat: "goals" | "assists" | "rating" | "xg";
  value: number;
  label: string;
  rank: number;
}

export interface ShotMapCard {
  type: "shot-map";
  player: PlayerWithStats;
  shots: Shot[];
}

export interface Shot {
  x: number;
  y: number;
  xg: number;
  result: string;
  situation: string;
  shot_type: string;
  last_action: string | null;
  minute: number;
  player_id_us: string;
  home_team: string;
  away_team: string;
  match_date: string;
  /** True when this "goal" is an own goal — render distinctly, never count it
   *  as a goal the player scored. Set on WC (BSD) shots and club shots. */
  is_own_goal?: boolean;
  /** Which provider the shot (and its xG model) came from. Club shots only. */
  source?: "understat" | "bsd";
  /** The shot's id from that provider (club_shots.shot_id): what the viz API
   *  addresses one shot by. Club shots only. A match shown from BSD switches
   *  to Understat's shots (and ids) once Understat has it. */
  understat_shot_id?: string;
}

export interface HeadToHeadCard {
  type: "h2h";
  stat: string;
  playerA: PlayerWithStats;
  playerB: PlayerWithStats;
  valueA: number;
  valueB: number;
}

export interface DidYouKnowCard {
  type: "did-you-know";
  fact: string;
  player: PlayerWithStats;
}

export interface MatchResultCard {
  type: "match-result";
  match: Match;
  homeBadge: string | null;
  awayBadge: string | null;
  homeSlug: string | null;
  awaySlug: string | null;
}

export type FeedCard =
  | StatSparkCard
  | ShotMapCard
  | HeadToHeadCard
  | DidYouKnowCard
  | MatchResultCard;
