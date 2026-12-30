"use client";

import { useMemo, useState } from "react";
import type { DefensiveAction, DefensiveFilter } from "@/types/player";
import {
  extractMatches,
  filterByMatch,
  type MatchOption,
  type MatchSelection,
  type TeamBadge,
} from "./match-filter-strip";

/* ─── Action types: colour, symbol and copy ─── */
export type ActionType = Exclude<DefensiveFilter, "all">;

export interface ActionSpec {
  label: string;
  one: string;
  col: string;
  desc: string;
  /** Symbol path in a −8…8 box, so every shape shares one transform. */
  path: string;
  rot: string;
  /**
   * Can this action be lost? Only tackles and aerial duels are contested.
   * WhoScored records every interception, clearance and ball recovery as
   * Successful — checked October 2026 across five players' seasons: 398 of
   * them, not one lost — so a win rate for those reads 100% forever and
   * says nothing. The key shows a win-rate ring only where this is true.
   */
  contested: boolean;
}

export const ACTION_TYPES: ActionType[] = ["Tackle", "Interception", "BallRecovery", "Aerial", "Clearance"];

export const ACTION: Record<ActionType, ActionSpec> = {
  Tackle: {
    label: "Tackles",
    one: "Tackle",
    col: "#D4637A",
    desc: "Won the ball from a dribbler",
    path: "M-1.8,-7H1.8V-1.8H7V1.8H1.8V7H-1.8V1.8H-7V-1.8H-1.8Z",
    rot: "rotate(45)",
    contested: true,
  },
  Interception: {
    label: "Interceptions",
    one: "Interception",
    col: "#4A90D9",
    desc: "Cut out an opponent pass",
    path: "M0,-7L7,0L0,7L-7,0Z",
    rot: "",
    contested: false,
  },
  BallRecovery: {
    label: "Recoveries",
    one: "Ball recovery",
    col: "#4CAF50",
    desc: "Picked up a loose ball",
    path: "M-6,0a6,6 0 1,0 12,0a6,6 0 1,0 -12,0Z",
    rot: "",
    contested: false,
  },
  Aerial: {
    label: "Aerials",
    one: "Aerial duel",
    col: "#E8A838",
    desc: "Contested header",
    path: "M0,-7L7,5.5L-7,5.5Z",
    rot: "",
    contested: true,
  },
  Clearance: {
    label: "Clearances",
    one: "Clearance",
    col: "#A0A0B8",
    desc: "Played the ball out of danger",
    path: "M-6.5,-2.6H0.5V-7L7,0L0.5,7V2.6H-6.5Z",
    rot: "",
    contested: false,
  },
};

/** The "All actions" tile borrows the recovery circle in neutral ink. */
export const ALL_SYMBOL = { path: ACTION.BallRecovery.path, rot: "" };

export const WON = "#4CAF50";
export const LOST = "#F44336";

export type Outcome = "all" | "won" | "lost";

/* ─── Pitch geometry (680 × 443 viewBox, attack → right) ─── */
export const VB_W = 680;
export const VB_H = 443;
export const PX = 4;
export const PY = 4;
export const PW = 672;
export const PH = 435.2;

/** WhoScored x (0 own goal → 100 opponent goal) → SVG x. */
export const sx = (x: number) => PX + (x / 100) * PW;
/** WhoScored y runs 0 = right touchline → 100 = left; SVG y runs down. */
export const sy = (y: number) => PY + ((100 - y) / 100) * PH;

export interface Item extends DefensiveAction {
  id: number;
  type: ActionType;
  ok: boolean;
  matchKey: string;
}

const isWon = (outcome: string) => outcome.toLowerCase() === "successful";

export const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export function zoneName(a: { x: number; y: number }): string {
  const lateral = a.y > 67 ? "Left" : a.y < 33 ? "Right" : "Central";
  const third = a.x < 33 ? "Defensive third" : a.x < 67 ? "Middle third" : "Attacking third";
  return `${lateral} · ${third}`;
}

/** The card's controls as a caller wants them on first render: the same
 *  keys and values as the tiles and chips. Used by the viz API and embeds
 *  (lib/viz); the site never passes it, so its defaults are unchanged. */
export interface DefensiveMapInitial {
  type?: DefensiveFilter;
  /** A key from matchOptions (`home|away|date`), or "all". */
  match?: MatchSelection;
  out?: Outcome;
  /** One action, by WhoScored event id: picked, as a click on it does. */
  actionId?: string | null;
}

export interface DefensiveMapModelInput {
  actions: DefensiveAction[];
  teamName: string | null;
  teams?: TeamBadge[];
  competitionLabel?: string;
  neutralVenue?: boolean;
  initial?: DefensiveMapInitial;
}

/**
 * Filter state and every derived number for the defensive actions card —
 * tiles, outcome counts, rings, thirds and the selected action — kept out of
 * the markup so the card reads as layout only.
 */
export function useDefensiveMapModel({
  actions,
  teamName,
  teams = [],
  competitionLabel = "2025/26 · Premier League",
  neutralVenue = false,
  initial,
}: DefensiveMapModelInput) {
  const [type, setTypeRaw] = useState<DefensiveFilter>(initial?.type ?? "all");
  const [matchSel, setMatchRaw] = useState<MatchSelection>(initial?.match ?? "all");
  const [out, setOutRaw] = useState<Outcome>(initial?.out ?? "all");
  // undefined = the reader has not picked yet, so the caller's pick (if any)
  // stands; any pick or filter change replaces it with a number or null.
  const [selIdRaw, setSelId] = useState<number | null | undefined>(undefined);
  const [hovId, setHovId] = useState<number | null>(null);

  /* Any filter change invalidates the selection. */
  const setType = (t: DefensiveFilter) => { setTypeRaw(t); setSelId(null); };
  const setMatch = (m: MatchSelection) => { setMatchRaw(m); setSelId(null); };
  const setOut = (o: Outcome) => { setOutRaw(o); setSelId(null); };

  const matchOptions = useMemo(() => extractMatches(actions, teamName, teams), [actions, teamName, teams]);
  const matchByKey = useMemo(() => new Map(matchOptions.map((m) => [m.key, m])), [matchOptions]);

  /** Known action types only, chronological, each with a stable id. */
  const items = useMemo<Item[]>(() => {
    return actions
      .filter((a): a is DefensiveAction & { event_type: ActionType } => a.event_type in ACTION)
      .map((a) => ({
        ...a,
        type: a.event_type,
        ok: isWon(a.outcome),
        matchKey: `${a.home_team}|${a.away_team}|${a.match_date}`,
      }))
      .sort((a, b) => a.match_date.localeCompare(b.match_date) || a.minute - b.minute)
      .map((a, id) => ({ ...a, id }));
  }, [actions]);

  /** The caller's pick, as an item id: ids are assigned after the sort above,
   *  so the event id is looked up rather than used as a position. */
  const initialActionId = initial?.actionId ?? null;
  const initialSelId = useMemo(
    () => (initialActionId ? items.find((a) => a.event_id === initialActionId)?.id ?? null : null),
    [items, initialActionId],
  );
  const selId = selIdRaw === undefined ? initialSelId : selIdRaw;

  const inMatch = useMemo(() => filterByMatch(items, matchSel), [items, matchSel]);
  /** Match + outcome applied — what the tiles and rings count. */
  const base = useMemo(
    () => (out === "all" ? inMatch : inMatch.filter((a) => (out === "won") === a.ok)),
    [inMatch, out],
  );
  /** Everything applied — what the pitch draws. */
  const list = useMemo(() => (type === "all" ? base : base.filter((a) => a.type === type)), [base, type]);

  const selected = list.find((a) => a.id === selId) ?? null;
  const hovered = list.find((a) => a.id === hovId) ?? null;

  const tiles = [
    { id: "all" as DefensiveFilter, label: "All actions", col: null as string | null, ...ALL_SYMBOL },
    ...ACTION_TYPES.map((k) => ({ id: k as DefensiveFilter, label: ACTION[k].label, col: ACTION[k].col, path: ACTION[k].path, rot: ACTION[k].rot })),
  ].map((t) => {
    const of = t.id === "all" ? base : base.filter((a) => a.type === t.id);
    const won = of.filter((a) => a.ok).length;
    return { ...t, n: of.length, rate: of.length ? `${pct(won, of.length)} won` : "", on: type === t.id };
  });

  const pre = type === "all" ? inMatch : inMatch.filter((a) => a.type === type);
  const outcomes = (
    [
      ["all", "All"],
      ["won", "Won"],
      ["lost", "Lost"],
    ] as const
  ).map(([id, label]) => ({
    id,
    label,
    n: id === "all" ? pre.length : pre.filter((a) => (id === "won") === a.ok).length,
    on: out === id,
  }));

  const rings = ACTION_TYPES.map((k) => {
    const of = base.filter((a) => a.type === k);
    const won = of.filter((a) => a.ok).length;
    return { id: k, ...ACTION[k], n: of.length, won, frac: of.length ? won / of.length : 0, pct: pct(won, of.length), on: type === k };
  });

  const thirdCounts = [0, 0, 0];
  for (const a of list) thirdCounts[a.x < 33 ? 0 : a.x < 67 ? 1 : 2]++;
  const thirds = thirdCounts.map((n) => ({ n, w: `${(n / (list.length || 1)) * 100}%` }));

  const selectedMatch = matchSel !== "all" ? matchByKey.get(matchSel) ?? null : null;
  const matchLabel = (m: MatchOption) => `vs ${m.opponent}${neutralVenue ? "" : ` (${m.venue})`}`;
  const meta = selectedMatch
    ? `${matchLabel(selectedMatch)} · ${selectedMatch.dateLabel}`
    : `${competitionLabel} · ${matchOptions.length} ${matchOptions.length === 1 ? "match" : "matches"}`;

  /** Step through the drawn list, wrapping at either end. */
  const step = (d: number) => {
    if (!selected || list.length === 0) return;
    const i = list.indexOf(selected);
    setSelId(list[(i + d + list.length) % list.length].id);
  };

  /** Select an action even if the current type/outcome filters hide it. */
  const reveal = (a: Item) => {
    if (!list.includes(a)) {
      setTypeRaw("all");
      setOutRaw("all");
    }
    setSelId(a.id);
  };

  return {
    neutralVenue,
    meta,
    // filters
    type,
    setType,
    out,
    setOut,
    matchSel,
    setMatch,
    matchOptions,
    matchByKey,
    matchLabel,
    // interaction
    selected,
    hovered,
    select: (id: number | null) => { setSelId(id); setHovId(null); },
    setHovId,
    step,
    reveal,
    // derived
    items,
    list,
    tiles,
    outcomes,
    rings,
    thirds,
  };
}

export type DefensiveMapModel = ReturnType<typeof useDefensiveMapModel>;
