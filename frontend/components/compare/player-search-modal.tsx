"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import type { PooledCompareCandidate } from "@/types/player";

/**
 * Search modal that picks the second player to compare against.
 *
 * Behaviour:
 *   - Empty query state: the top 5 by minutes from the current
 *     player's OWN league, so users who tap "Compare" without a
 *     specific opponent in mind get suggestions from players he
 *     actually faces.
 *   - Search state: client-side substring filter on player name,
 *     across EVERY league, grouped under league headers. Match is
 *     case-insensitive and accent-insensitive (so typing "alvarez"
 *     matches "Álvarez").
 *   - Headers only appear when the visible results span more than
 *     one league — a lone "Premier League" heading above a list of
 *     Premier League players is noise.
 *   - The current player (slugA) is always excluded — comparing a
 *     player to themselves is blocked at the route level too, but
 *     hiding self here keeps the list clean.
 *
 * Cross-league results are offered deliberately: the compare route
 * permits any pairing, and the page itself states what does and does
 * not survive the league boundary (percentile ranks are computed
 * within a league; per-90 stats and maps are not). Hiding the option
 * here would not make the comparison more honest, only unreachable.
 *
 * Closing:
 *   - Escape key
 *   - Click on the backdrop
 *   - Click the close button
 *   - Selecting a candidate (the link navigates and the modal
 *     unmounts naturally)
 */

interface Props {
  onClose: () => void;
  currentPlayerSlug: string;
  currentPlayerName: string;
  candidates: PooledCompareCandidate[];
  /** The current player's competition — seeds the empty state. */
  ownCompetitionCode: string;
}

/** Most rows rendered per league before the list asks you to keep typing.
 *  A one-letter query matches hundreds of names across two leagues, and
 *  every row carries a photo and a badge. */
const MAX_PER_LEAGUE = 25;

interface LeagueGroup {
  code: string;
  name: string;
  rows: PooledCompareCandidate[];
  /** Matches beyond MAX_PER_LEAGUE, for the "keep typing" hint. */
  overflow: number;
}

/** Strip diacritics + lowercase so search matches "Alvarez" against "Álvarez". */
function normaliseForSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");
}

export function PlayerSearchModal({
  onClose,
  currentPlayerSlug,
  currentPlayerName,
  candidates,
  ownCompetitionCode,
}: Props) {
  const [query, setQuery] = useState("");

  // Exclude self from any list state.
  const pool = useMemo(
    () =>
      candidates.filter(
        (c) => c.normalized_name.replace(/ /g, "-") !== currentPlayerSlug,
      ),
    [candidates, currentPlayerSlug],
  );

  // Results as league groups. `pool` arrives own-league-first and sorted by
  // minutes within each league, and a Map preserves insertion order, so the
  // player's own league leads without re-sorting here.
  const groups = useMemo<LeagueGroup[]>(() => {
    const q = query.trim();
    const rows =
      q.length === 0
        ? // Empty state stays in-league: cross-league suggestions are a
          // worse default than "the best players he plays against".
          pool
            .filter((c) => c.competition_code === ownCompetitionCode)
            .slice(0, 5)
        : (() => {
            const needle = normaliseForSearch(q);
            return pool.filter((c) =>
              normaliseForSearch(c.name).includes(needle),
            );
          })();

    const byLeague = new Map<string, LeagueGroup>();
    for (const c of rows) {
      let g = byLeague.get(c.competition_code);
      if (!g) {
        g = {
          code: c.competition_code,
          name: c.competition_name,
          rows: [],
          overflow: 0,
        };
        byLeague.set(c.competition_code, g);
      }
      if (g.rows.length < MAX_PER_LEAGUE) g.rows.push(c);
      else g.overflow += 1;
    }
    return [...byLeague.values()];
  }, [pool, query, ownCompetitionCode]);

  const resultCount = groups.reduce((n, g) => n + g.rows.length, 0);
  // A header per league only earns its space when there is more than one.
  const showLeagueHeaders = groups.length > 1;
  const leagueCount = useMemo(
    () => new Set(pool.map((c) => c.competition_code)).size,
    [pool],
  );
  const ownLeagueName =
    pool.find((c) => c.competition_code === ownCompetitionCode)
      ?.competition_name ?? null;

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Lock background scroll while modal is open.
  useEffect(() => {
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = orig;
    };
  }, []);

  return (
    // Outer container sized to the *dynamic* viewport (100dvh) so iOS
    // Safari shrinks it when the keyboard appears. Modal is centred
    // both axes so it floats above the keyboard with breathing room
    // rather than getting flush-pushed against it (bottom-sheet style
    // looked cramped when the keyboard ate the bottom 45% of screen).
    <div
      className="fixed left-0 right-0 top-0 h-[100dvh] z-50 flex items-center justify-center px-3 sm:px-0"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      {/* Modal panel — centred card on every breakpoint. max-h uses dvh
          so the panel itself respects the visible viewport when the
          on-screen keyboard is open on iOS. */}
      <div
        className="relative w-full max-w-md mx-auto bg-bg-card dark:bg-greys-800 border border-text-primary/[0.08] rounded-[var(--radius-card)] flex flex-col max-h-[75dvh] sm:max-h-[80dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b border-text-primary/[0.06] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-mono uppercase tracking-[2px] text-text-primary/35">
              Compare {currentPlayerName} with…
            </p>
            <p className="text-[12px] text-text-primary/55 mt-0.5">
              {leagueCount > 1
                ? "Search any player, any league"
                : "Pick any player to compare"}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 w-7 h-7 rounded-full bg-text-primary/[0.04] hover:bg-text-primary/[0.08] text-text-primary/55 hover:text-text-primary/85 flex items-center justify-center transition-colors"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Search input */}
        <div className="px-4 pt-3 pb-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search players…"
            autoFocus
            className="w-full px-3 py-2 rounded-lg bg-text-primary/[0.04] border border-text-primary/[0.06] focus:border-text-primary/15 outline-none text-sm text-text-primary/85 placeholder:text-text-primary/30 transition-colors"
          />
        </div>

        {/* Empty-state hint — names the league so the in-league default is
            stated rather than silently assumed. */}
        {query.trim().length === 0 && (
          <p className="px-4 py-1 text-[10px] font-mono uppercase tracking-[2px] text-text-primary/30">
            {ownLeagueName
              ? `Suggested · most-played in ${ownLeagueName}`
              : "Suggested · most-played players"}
          </p>
        )}

        {/* Result list, grouped by league. */}
        <div className="flex-1 overflow-y-auto">
          {resultCount === 0 ? (
            <p className="px-4 py-6 text-sm text-text-primary/40 text-center">
              No player match &ldquo;{query}&rdquo;
            </p>
          ) : (
            groups.map((g) => (
              <div key={g.code}>
                {showLeagueHeaders && (
                  <p className="sticky top-0 z-10 bg-bg-card/95 dark:bg-greys-800/95 backdrop-blur-sm px-4 py-1.5 text-[10px] font-mono uppercase tracking-[2px] text-text-primary/35 border-b border-text-primary/[0.05]">
                    {g.name}
                    {g.code !== ownCompetitionCode && (
                      <span className="ml-1.5 normal-case tracking-normal text-text-primary/25">
                        · different league
                      </span>
                    )}
                  </p>
                )}
                <ul className="divide-y divide-text-primary/[0.04]">
                  {g.rows.map((c) => (
                    <CandidateRow
                      key={c.lens_player_id}
                      candidate={c}
                      currentPlayerSlug={currentPlayerSlug}
                      onNavigate={onClose}
                    />
                  ))}
                </ul>
                {g.overflow > 0 && (
                  <p className="px-4 py-2 text-[11px] text-text-primary/30">
                    +{g.overflow} more in {g.name} — keep typing to narrow.
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}


/** One result row. Lifted out of the list body when results gained league
 *  grouping — three levels of nesting inside two maps was unreadable. */
function CandidateRow({
  candidate: c,
  currentPlayerSlug,
  onNavigate,
}: {
  candidate: PooledCompareCandidate;
  currentPlayerSlug: string;
  onNavigate: () => void;
}) {
  const otherSlug = c.normalized_name.replace(/ /g, "-");
  const colour = c.colour_primary ?? "#888";

  return (
    <li>
      <Link
        href={`/compare/${currentPlayerSlug}/${otherSlug}`}
        onClick={onNavigate}
        className="flex items-center gap-3 px-4 py-2.5 hover:bg-text-primary/[0.03] transition-colors"
      >
        {c.photo_url ? (
          <Image
            src={c.photo_url}
            alt={c.name}
            width={36}
            height={36}
            className="w-9 h-9 rounded-full object-cover bg-text-primary/[0.04] border border-text-primary/[0.06]"
          />
        ) : (
          <div className="w-9 h-9 rounded-full bg-text-primary/[0.04] border border-text-primary/[0.06] flex items-center justify-center text-text-primary/40 text-sm">
            {c.name.charAt(0)}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold text-text-primary/85 truncate">
            {c.name}
          </p>
          <p className="text-[10px] text-text-primary/40 truncate flex items-center gap-1.5">
            {c.badge_url && (
              <Image
                src={c.badge_url}
                alt=""
                width={12}
                height={12}
                className="w-3 h-3 inline-block shrink-0"
              />
            )}
            <span style={{ color: `${colour}cc` }}>{c.team_name}</span>
            {c.position_raw && (
              <>
                <span className="text-text-primary/15">·</span>
                <span>{c.position_raw}</span>
              </>
            )}
          </p>
        </div>
        <span className="font-mono text-[10px] text-text-primary/30 tabular-nums shrink-0">
          {c.minutes_us} mins
        </span>
      </Link>
    </li>
  );
}
