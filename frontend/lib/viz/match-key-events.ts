import "server-only";

import { getMatchHeader, getMatchKeyEvents } from "@/lib/queries/match";
import type { MatchKeyEvent } from "@/types/match";
import { bad, type VizResult } from "./common";
import { matchSides } from "./match-attack-routes";
import { loadMatch } from "./match-common";

/* KEY EVENTS. Its one control (components/match/match-key-events.tsx):
     filter  the chips: all, goals, cards, subs (only kinds that happened,
             as the card drops empty chips)
   Hovering an event only highlights it; it is not a pick. */

const KIND_BY_PARAM = { all: null, goals: "g", cards: "c", subs: "s" } as const;
type FilterParam = keyof typeof KIND_BY_PARAM;
export const KEY_EVENT_FILTERS = Object.keys(KIND_BY_PARAM) as FilterParam[];
const kindOf = (e: MatchKeyEvent) => (e.event_type === "Goal" ? "g" : e.event_type === "Card" ? "c" : "s");

export interface KeyEventsData {
  context: string[];
  match: { slug: string };
  filters: { filter: FilterParam };
  options: { filter: string[] };
  summary: { lines: string[] };
  props: {
    events: MatchKeyEvent[];
    home: ReturnType<typeof matchSides>["home"];
    away: ReturnType<typeof matchSides>["away"];
    score: { home: number; away: number };
    matchweek: number | null;
    initialFilter: "g" | "c" | "s" | null;
  };
  dataVersion: string;
}

export async function loadMatchKeyEvents(slug: string, params: { filter?: string }): Promise<VizResult<KeyEventsData>> {
  const loaded = await loadMatch(slug);
  if (!loaded.ok) return loaded;
  const { match, context } = loaded.data;
  if (!match.ws_match_id) return { ok: false, status: 404, error: "This match has no event data." };
  const [events, header] = await Promise.all([getMatchKeyEvents(match.ws_match_id), getMatchHeader(match.lens_match_id)]);
  if (events.length === 0) return { ok: false, status: 404, error: "This match has no key events yet." };

  const live = KEY_EVENT_FILTERS.filter((f) => KIND_BY_PARAM[f] === null || events.some((e) => kindOf(e) === KIND_BY_PARAM[f]));
  const filter = (params.filter ?? "all") as FilterParam;
  if (!live.includes(filter)) return bad("filter", filter, live);
  const kind = KIND_BY_PARAM[filter];
  const shown = kind ? events.filter((e) => kindOf(e) === kind) : events;
  const line = (e: MatchKeyEvent) =>
    `${e.minute}' ${e.event_type === "Goal" ? (e.is_own_goal ? "own goal" : "goal") : e.event_type === "Card" ? `${(e.card_type ?? "").toLowerCase()} card` : "sub"} ${e.player_name} (${e.team})`;

  return {
    ok: true,
    data: {
      context,
      match: { slug: loaded.data.slug },
      filters: { filter },
      options: { filter: live },
      summary: { lines: shown.map(line) },
      props: {
        events,
        ...matchSides(match),
        score: { home: match.home_score ?? 0, away: match.away_score ?? 0 },
        matchweek: header?.matchweek ?? null,
        initialFilter: kind,
      },
      dataVersion: `${events.length}:${events.map((e) => e.minute).join(".")}`,
    },
  };
}
