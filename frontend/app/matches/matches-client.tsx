"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import type { MatchWithTeams } from "@/types/team";
import type { Competition } from "@/lib/queries/competitions";
import { LEAGUE_CRESTS, isLeagueId } from "@/lib/constants/leagues";

/** A row from get_matches_by_month, which now labels its own competition. */
type CalendarMatch = MatchWithTeams & { competition_code: string | null };

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function matchSlug(m: MatchWithTeams): string {
  const home = m.home_team.toLowerCase().replace(/\s+/g, "-");
  const away = m.away_team.toLowerCase().replace(/\s+/g, "-");
  return `${home}-vs-${away}-${m.match_date}`;
}

function formatDay(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]}`;
}

/** Group matches by date */
function groupByDate<T extends { match_date: string }>(
  matches: T[],
): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const m of matches) {
    const arr = map.get(m.match_date) ?? [];
    arr.push(m);
    map.set(m.match_date, arr);
  }
  return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
}

export function MatchesClient({
  competitions,
}: {
  /** Live competitions, in display order. Empty renders no filter at all. */
  competitions: Competition[];
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1-based
  const [matches, setMatches] = useState<CalendarMatch[]>([]);
  const [loading, setLoading] = useState(true);
  /** null = every competition. */
  const [competition, setCompetition] = useState<string | null>(null);

  // The competition is filtered in SQL rather than in the browser: a month is
  // 50 matches today, but the calendar walks backwards through whole seasons
  // and there is no reason to ship rows the page is about to discard.
  const fetchMatches = useCallback(
    async (yr: number, mo: number, comp: string | null) => {
      setLoading(true);
      // Through our own route, not Supabase from the browser: see
      // app/api/matches/route.ts for why the key no longer ships here.
      const qs = new URLSearchParams({ yr: String(yr), mo: String(mo) });
      if (comp) qs.set("comp", comp);
      try {
        const res = await fetch(`/api/matches?${qs}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setMatches((await res.json()) as CalendarMatch[]);
      } catch (error) {
        console.error("getMatchesByMonth error:", error);
        setMatches([]);
      }
      setLoading(false);
    },
    [],
  );

  useEffect(() => {
    fetchMatches(year, month, competition);
  }, [year, month, competition, fetchMatches]);

  function prevMonth() {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  }

  const activeCompetition = competition
    ? competitions.find((c) => c.code === competition) ?? null
    : null;
  const grouped = groupByDate(matches);
  const played = matches.filter((m) => m.home_score !== null);
  const upcoming = matches.filter((m) => m.home_score === null);

  return (
    <div className="max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-5">
      {/* Header */}
      <div className="text-center mb-5">
        <h1 className="text-[18px] font-black tracking-tight text-text-primary/90 mb-0.5">
          Matches
        </h1>
        <p className="text-[11px] text-text-primary/25 font-medium">
          {activeCompetition
            ? `${activeCompetition.name} fixture calendar`
            : "Premier League and La Liga fixture calendar"}
        </p>
      </div>

      {/* Competition filter.
          Rendered only when there is a genuine choice — one live competition
          is not a filter, it is a label, and the heading above already says
          which one. */}
      {competitions.length > 1 && (
        <div
          role="group"
          aria-label="Competition"
          className="flex flex-wrap items-center justify-center gap-1.5 mb-4"
        >
          {[null, ...competitions.map((c) => c.code)].map((code) => {
            const active = competition === code;
            const meta = competitions.find((c) => c.code === code);
            const accent = meta?.colour_primary ?? undefined;
            // The crest registry is keyed on slug, and only competitions we
            // have artwork for get one. Anything without falls back to its
            // short label, so a new competition is legible before someone
            // draws it a crest.
            const crest =
              meta && isLeagueId(meta.slug) ? LEAGUE_CRESTS[meta.slug] : null;
            const label = meta?.name ?? "All competitions";

            return (
              <button
                key={code ?? "all"}
                type="button"
                aria-pressed={active}
                aria-label={label}
                title={label}
                onClick={() => setCompetition(code)}
                className={[
                  "inline-flex items-center justify-center rounded-full border transition-colors",
                  crest ? "h-9 px-3" : "px-3 py-1.5",
                  "font-mono text-[11px] uppercase tracking-[1.2px]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30",
                  active
                    ? "border-text-primary/15 bg-text-primary/[0.07] font-extrabold text-text-primary"
                    : "border-text-primary/[0.06] font-semibold text-text-primary/40 hover:bg-text-primary/[0.03] hover:text-text-primary/70",
                ].join(" ")}
                style={
                  active && accent
                    ? { backgroundColor: `${accent}1f`, borderColor: `${accent}66` }
                    : undefined
                }
              >
                {crest ? (
                  <>
                    {/* Letterboxed to a fixed 26px width at the crest's own
                        height — each badge has a different natural aspect
                        ratio, and a square box shrinks the flat ones to
                        illegibility. Inactive crests are dimmed and
                        desaturated rather than hidden, so the row still reads
                        as a set of choices. */}
                    <img
                      src={crest.logo}
                      alt=""
                      width={26}
                      height={crest.logoHeight}
                      className={[
                        "shrink-0 object-contain transition-[opacity,filter] duration-200",
                        crest.logoDark ? "dark:hidden" : "",
                      ].join(" ")}
                      style={{
                        width: 26,
                        height: crest.logoHeight,
                        opacity: active ? 1 : 0.5,
                        filter: active ? "none" : "saturate(0.4)",
                      }}
                    />
                    {crest.logoDark && (
                      <img
                        src={crest.logoDark}
                        alt=""
                        width={26}
                        height={crest.logoHeight}
                        className="hidden shrink-0 object-contain transition-[opacity,filter] duration-200 dark:block"
                        style={{
                          width: 26,
                          height: crest.logoHeight,
                          opacity: active ? 1 : 0.5,
                          filter: active ? "none" : "saturate(0.4)",
                        }}
                      />
                    )}
                  </>
                ) : (
                  (meta?.short_label ?? meta?.name ?? "All")
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Month picker */}
      <div className="flex items-center justify-between mb-5 rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] px-2 py-2.5">
        <button
          onClick={prevMonth}
          className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-text-primary/[0.04] transition-colors"
          aria-label="Previous month"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-text-primary/50">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <div className="text-center">
          <p className="text-[15px] font-bold text-text-primary/80">
            {MONTH_NAMES[month - 1]} {year}
          </p>
          {!loading && (
            <p className="font-mono text-[9px] text-text-primary/25 mt-0.5">
              {played.length} played · {upcoming.length} upcoming
            </p>
          )}
        </div>

        <button
          onClick={nextMonth}
          className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-text-primary/[0.04] transition-colors"
          aria-label="Next month"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-text-primary/50">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      {/* Match list */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="w-5 h-5 border-2 border-text-primary/10 border-t-text-primary/40 rounded-full animate-spin" />
        </div>
      ) : matches.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-[13px] text-text-primary/30">No matches this month</p>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(([date, dayMatches]) => (
            <div key={date}>
              {/* Date header */}
              <p className="font-mono text-[9px] uppercase tracking-[1.5px] text-text-primary/20 mb-2 px-1">
                {formatDay(date)}
              </p>

              <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
                {dayMatches.map((m, i) => (
                  <MatchRow key={m.lens_match_id} match={m} isLast={i === dayMatches.length - 1} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MatchRow({ match, isLast }: { match: MatchWithTeams; isLast: boolean }) {
  const played = match.home_score !== null;
  const homeWin = played && (match.home_score ?? 0) > (match.away_score ?? 0);
  const awayWin = played && (match.away_score ?? 0) > (match.home_score ?? 0);

  return (
    <Link href={`/match/${matchSlug(match)}`} className="block">
      <div
        className={`flex items-center gap-2.5 px-3.5 py-3 transition-colors hover:bg-text-primary/[0.02] ${
          !isLast ? "border-b border-text-primary/[0.03]" : ""
        }`}
      >
        {/* Home team */}
        <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
          <span
            className={`text-[12px] font-semibold truncate ${
              played ? (homeWin ? "text-text-primary/75" : "text-text-primary/35") : "text-text-primary/50"
            }`}
          >
            {match.home_team}
          </span>
          {match.home_badge ? (
            <Image src={match.home_badge} alt="" width={24} height={24} className="object-contain shrink-0" />
          ) : (
            <div
              className="w-6 h-6 rounded-full shrink-0"
              style={{ background: match.home_colour ?? "#333" }}
            />
          )}
        </div>

        {/* Score or time */}
        <div className="w-[56px] text-center shrink-0">
          {played ? (
            <span className="font-mono text-[15px] font-black text-text-primary/70 tracking-wider whitespace-nowrap">
              {match.home_score} - {match.away_score}
            </span>
          ) : (
            <span className="font-mono text-[10px] font-bold text-text-primary/20 uppercase">
              TBD
            </span>
          )}
        </div>

        {/* Away team */}
        <div className="flex-1 flex items-center gap-2 min-w-0">
          {match.away_badge ? (
            <Image src={match.away_badge} alt="" width={24} height={24} className="object-contain shrink-0" />
          ) : (
            <div
              className="w-6 h-6 rounded-full shrink-0"
              style={{ background: match.away_colour ?? "#333" }}
            />
          )}
          <span
            className={`text-[12px] font-semibold truncate ${
              played ? (awayWin ? "text-text-primary/75" : "text-text-primary/35") : "text-text-primary/50"
            }`}
          >
            {match.away_team}
          </span>
        </div>
      </div>
    </Link>
  );
}
