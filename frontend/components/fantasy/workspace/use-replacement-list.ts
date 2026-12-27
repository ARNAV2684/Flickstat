"use client";

import { useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import {
  fplTeamHref,
  parseGameweek,
  parseReach,
  REPLACEMENT_BATCH_SIZE,
  type Reach,
  type ReplacementSort,
} from "@/lib/utils/fpl-replacements";
import { overBudgetBy } from "@/lib/utils/fpl-suggest";
import { useAffordableBand } from "../replacements/affordable-cache";
import { compareSubject, useFplSelection } from "../replacements/selection-context";
import { sortReplacements, SUGGESTED_SORT } from "../replacements/sort";
import { useStretchBand } from "./use-stretch-band";
import type { ClubOption } from "./workspace-toolbar";

/**
 * The list of possible replacements and everything that narrows or orders it.
 * One hook, because the desktop view and the phone's drawer show the same list
 * in different surroundings.
 *
 * ONE LIST FROM TWO BANDS. The players in budget and those up to one step over
 * it are merged; the "Suggested" order puts the ones over budget in the last
 * group, and sorting by a stat orders them all together.
 *
 * THE REACH IS STATE HERE, MIRRORED INTO `?st=` WITHOUT A NAVIGATION. A
 * `<Link>` to `?st=` would re-run the squad's server boundary, unmount this
 * and throw away the search, club and sort. `history.replaceState` updates the
 * URL, so a refresh or a share keeps it, and Next keeps `useSearchParams` in
 * step without a round trip. "£0" is the default, so choosing it takes `st`
 * out of the URL.
 *
 * Search is deferred, so typing stays responsive while a few hundred rows
 * filter and sort behind it.
 */

const PLURAL: Record<string, string> = {
  GKP: "goalkeepers",
  DEF: "defenders",
  MID: "midfielders",
  FWD: "forwards",
};

export function positionPlural(positionShort: string | null): string {
  return (positionShort && PLURAL[positionShort]) || "players";
}

function matches(row: FplCandidate, needle: string): boolean {
  if (!needle) return true;
  return [row.web_name, row.player_name ?? "", row.club, row.club_short].some(
    (field) => field.toLowerCase().includes(needle),
  );
}

export function useReplacementList() {
  const { selectedElementId, setCompareList } = useFplSelection();
  const searchParams = useSearchParams();
  const gameweek = parseGameweek(searchParams.get("gw"));

  const [reach, setReach] = useState<Reach>(() =>
    parseReach(searchParams.get("st")),
  );
  const [query, setQuery] = useState("");
  const [club, setClub] = useState<number | null>(null);
  const [sort, setSortState] = useState<ReplacementSort>(SUGGESTED_SORT);
  const [visible, setVisible] = useState(REPLACEMENT_BATCH_SIZE);
  const needle = useDeferredValue(query.trim().toLowerCase());

  // ANOTHER PLAYER OR GAMEWEEK IS ANOTHER LIST: back to "Suggested", the first
  // batch and an empty search, which was for a name in the last position. The
  // club stays; it is as good a filter for a defender as for a forward.
  // Adjusted during render, so the new list's first paint is already right.
  const subject = compareSubject(selectedElementId, gameweek);
  const [seen, setSeen] = useState(subject);
  if (subject !== seen) {
    setSeen(subject);
    setSortState(SUGGESTED_SORT);
    setVisible(REPLACEMENT_BATCH_SIZE);
    setQuery("");
  }

  const band = useAffordableBand(selectedElementId, gameweek);
  const stretch = useStretchBand(selectedElementId, gameweek, reach);
  const ok = band !== null && band.state === "ok" ? band.data : null;

  function changeReach(next: Reach) {
    setReach(next);
    window.history.replaceState(
      null,
      "",
      fplTeamHref({ gw: gameweek }, { st: next }),
    );
  }

  // Row 60 of one order has nothing to do with row 60 of another.
  function setSort(next: ReplacementSort) {
    setSortState(next);
    setVisible(REPLACEMENT_BATCH_SIZE);
  }

  const merged = useMemo(() => {
    if (!ok) return [];
    const extra = reach === 0 || !stretch.data ? [] : stretch.data.band.rows;
    // Disjoint by construction (up to the budget, above it), but a repeated
    // key would be worse than this check.
    const held = new Set(ok.band.rows.map((r) => r.fpl_element_id));
    return [
      ...ok.band.rows,
      ...extra.filter((r) => !held.has(r.fpl_element_id)),
    ];
  }, [ok, reach, stretch.data]);

  // From the whole list, so choosing a club never empties the menu.
  const clubs = useMemo<ClubOption[]>(() => {
    if (!ok) return [];
    const byCode = new Map<number, ClubOption>();
    for (const row of merged) {
      const entry = byCode.get(row.fpl_team_code) ?? {
        code: row.fpl_team_code,
        name: row.club,
        affordable: 0,
      };
      if (overBudgetBy(row, ok.budget) <= 0) entry.affordable += 1;
      byCode.set(row.fpl_team_code, entry);
    }
    return [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [merged, ok]);

  const rows = useMemo(() => {
    if (!ok) return [];
    const kept = merged.filter(
      (row) =>
        (club === null || row.fpl_team_code === club) && matches(row, needle),
    );
    return sortReplacements(kept, sort, ok.budget);
  }, [merged, club, needle, sort, ok]);

  // So "Next candidate" on the head-to-head card walks this list, filters and
  // order included, and goes on doing so once the list is closed.
  useEffect(() => {
    setCompareList({ subject, rows });
  }, [setCompareList, subject, rows]);

  // For the empty list: the cheapest player who matches, whatever he costs.
  // "Nobody within £5.6m" is more use with "the cheapest is £5.9m" beside it.
  const cheapest = useMemo(() => {
    if (!ok || rows.length > 0) return null;
    return (
      [...ok.band.rows, ...(stretch.data?.band.rows ?? [])]
        .filter(
          (r) =>
            (club === null || r.fpl_team_code === club) && matches(r, needle),
        )
        .sort((a, b) => a.price - b.price)[0] ?? null
    );
  }, [ok, rows, stretch.data, club, needle]);

  return {
    /** Null while loading; its `state` says why there is no list. */
    band,
    /** The band's payload: your player, the bank and the budget. */
    ok,
    /** Filtered and in order. Draw the first `visible`. */
    rows,
    /** How many the search and club are hiding. */
    hiddenByFilters: merged.length - rows.length,
    visible,
    showMore: () => setVisible((v) => v + REPLACEMENT_BATCH_SIZE),
    /** Make sure row `index` is drawn. */
    reveal: (index: number) =>
      setVisible((v) =>
        index < v
          ? v
          : Math.ceil((index + 1) / REPLACEMENT_BATCH_SIZE) *
            REPLACEMENT_BATCH_SIZE,
      ),
    query,
    needle,
    setQuery,
    club,
    setClub,
    clubs,
    reach,
    changeReach,
    stretchFailed: stretch.failed,
    stretchStale: stretch.isStale,
    sort,
    setSort,
    cheapest,
  };
}

export type ReplacementList = ReturnType<typeof useReplacementList>;
