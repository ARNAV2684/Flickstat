"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { XgTableRow } from "@/types/team";
import { LeagueFilter } from "@/components/ui/league-filter";
import { LeagueBadge } from "@/components/home/league-badge";
import { useLeagueScope } from "@/lib/home/league-scope";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { LeagueTick } from "@/components/home/league-accent";

/**
 * xG Performance — a full-width sortable table, one row per team.
 *
 * It used to be a half-width stack of four-line cards (~95px a team, so ~1,900px
 * once all 20 were open) where every figure sat inline as prose: "For 24.3 → 27
 * actual +2.7". Nothing lined up between rows, which defeated the whole point —
 * this section exists to be *compared* across a league. It is now built on the
 * same column grammar as <TitleRace>: fixed COL widths, a sticky team cell
 * inside a horizontal scroller, mono header labels. ~44px a row.
 *
 * Two metrics, deliberately kept apart, because the old copy conflated them:
 *   xG Diff (xG for − xG against) is *underlying quality* — how the chances at
 *     both ends stack up. It is the default ranking, matching the SQL's ORDER BY.
 *   ± (goals − xG) is *finishing and goalkeeping* — whether the team beat the
 *     chances it actually had. This is the over/underperformance the old caption
 *     promised while colouring xG Diff instead.
 *
 * ▲/▼ encode valence (▲ always = better than expected), so colour is never the
 * only channel carrying meaning — including on the Against column, where the
 * arithmetic inverts (conceding fewer than expected is good).
 *
 * Comparative within a closed set — and doubly so, because the diverging bar is
 * normalised to the set's own largest |xG diff|. Merging leagues would corrupt
 * the scale, not just the ordering. Hence the league filter.
 */

const INITIAL = 8;

/* Theme-aware valence colours. The house literals rgba(74,222,128) /
   rgba(248,113,113) are green-400/red-400 — fine as text on #1A1819 (10:1 and
   6.3:1) but ~1.7:1 on the light paper, so the light theme takes the 700
   shades instead (4.8:1 and 6.2:1). */
const GOOD = "text-[#15803D] dark:text-[#4ADE80]";
const BAD = "text-[#B91C1C] dark:text-[#F87171]";

/* Column widths live in one place so the two header tiers and the body rows
   cannot drift apart. Full static class strings — Tailwind only scans those. */
const COL = {
  /* Rank lives *inside* the team cell rather than beside it: the team cell is
     the one that pins to left:0, so a separate rank column would slide under
     it the moment the stats scroll. */
  team: "sticky left-0 z-10 shrink-0 min-w-0 w-44 md:w-auto md:flex-1 pl-3 pr-2",
  xgf: "shrink-0 w-14 text-right",
  gf: "shrink-0 w-11 text-right",
  dfor: "shrink-0 w-17 text-right",
  xga: "shrink-0 w-14 text-right",
  ga: "shrink-0 w-11 text-right",
  dag: "shrink-0 w-17 text-right",
  /* Wider than the other stat columns: it carries the longest header ("xG Diff"
     plus a sort caret) and the row's largest type. */
  diff: "shrink-0 w-20 text-right",
  bar: "shrink-0 w-28 lg:w-40 pl-3 pr-4",
};

/* The pinned cell has to be opaque or the scrolling columns show through it.
   `bg-bg-primary` is the page colour token, so this follows the theme instead
   of hardcoding a hex. Dropped at md, where nothing sticks. */
const STICKY_BG = "bg-bg-primary md:bg-transparent";

const LABEL = "font-mono text-[10px] uppercase tracking-[1px] text-text-primary/25";

/* Rules dividing the three zones. `self-stretch` is what gives them height —
   every row is `items-center`, so a plain border on a cell would only be as
   tall as its own text. The attack/defence boundary is the loud one; the xG
   Diff rule is a whisper, just enough to stop the ranking metric bleeding into
   the defensive ±. They occupy the same slots in both header tiers and in the
   body, so the columns cannot drift. */
const RULE_STRONG = "shrink-0 self-stretch w-px mx-2 bg-text-primary/[0.13]";
const RULE_SOFT = "shrink-0 self-stretch w-px mx-2 bg-text-primary/[0.05]";

/* `self-stretch` only reaches the content box, so each segment would stop short
   of its row's vertical padding and the rule would come out dashed. These
   cancel the padding per context so the segments meet end to end and read as
   one line running the height of the table. */
const INSET_GROUP = "-mt-2.5 -mb-1";
const INSET_COLS = "-mb-2";
const INSET_ROW = "-my-2.5";

type SortKey = "diff" | "xgf" | "gf" | "dfor" | "xga" | "ga" | "dag";

/** Keys where a bigger number is the better/headline answer, so the first
 *  click should sort descending. The defensive columns invert: fewer goals
 *  and less xG conceded is the good end, so they open ascending. */
const DESC_FIRST: ReadonlySet<SortKey> = new Set(["diff", "xgf", "gf", "dfor"]);

interface Metric {
  row: XgTableRow;
  xgf: number;
  gf: number;
  dfor: number;
  xga: number;
  ga: number;
  dag: number;
  diff: number;
}

interface Props {
  xgTable: XgTableRow[];
}

export function XgSplits({ xgTable }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [perMatch, setPerMatch] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "diff",
    dir: "desc",
  });
  const { league, setLeague } = useLeagueScope();

  /* Mid-season the leagues are not all the same number of games in, and even
     within one league a postponement leaves a team a match short — so totals
     are not strictly comparable. Per-match divides everything through by
     matches played. The count itself is not a column (it says nothing about
     xG), it just sets the divisor. */
  const metrics = useMemo<Metric[]>(
    () =>
      xgTable.map((row) => {
        const mp = row.matches_played;
        const d = perMatch && mp > 0 ? mp : 1;
        const xgf = row.xg_for / d;
        const xga = row.xg_against / d;
        const gf = row.goals_for / d;
        const ga = row.goals_against / d;
        return { row, xgf, gf, dfor: gf - xgf, xga, ga, dag: ga - xga, diff: xgf - xga };
      }),
    [xgTable, perMatch],
  );

  const sorted = useMemo(() => {
    const dir = sort.dir === "desc" ? -1 : 1;
    return [...metrics].sort((a, b) => (a[sort.key] - b[sort.key]) * dir);
  }, [metrics, sort]);

  if (metrics.length === 0) return null;

  const visible = expanded ? sorted : sorted.slice(0, INITIAL);
  const hasMore = sorted.length > INITIAL;

  /* The diverging bar is centred on zero, so it needs the larger of the two
     extremes to stay symmetric — a league where the best side is +30 and the
     worst −12 must not draw −12 as a full-width bar. */
  const maxAbsDiff = Math.max(...metrics.map((m) => Math.abs(m.diff)), 0.001);

  const onSort = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "desc" ? "asc" : "desc" }
        : { key, dir: DESC_FIRST.has(key) ? "desc" : "asc" },
    );

  return (
    <div>
      {/* Header — title + league filter. Wraps to two lines on narrow phones
          rather than squeezing the filter rail. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-1.5">
        <p className="flex items-center gap-2 font-mono text-[14px] font-bold uppercase tracking-[2.5px] text-text-primary/35">
          <LeagueTick />
          xG Performance
        </p>
        <LeagueFilter
          variant="compact"
          value={league}
          onChange={(id) => {
            setLeague(id);
            setExpanded(false);
          }}
          label="Filter xG performance by league"
          className="md:hidden"
        />
        <LeagueBadge className="hidden md:inline-flex" />
      </div>

      <p className="text-[12px] leading-[1.6] text-text-primary/45 mb-3 max-w-[68ch]">
        <span className="font-semibold text-text-primary/60">xG Diff</span> ranks
        underlying quality — chances created minus chances conceded.{" "}
        <span className="font-semibold text-text-primary/60">±</span> is finishing
        and goalkeeping: actual goals minus expected.
      </p>

      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
        {/* Controls — scale toggle on the left, the ▲/▼ key on the right. The
            key lives here once instead of being re-stated on all 40 cells. */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 border-b border-(--league-hairline)">
          <div
            role="group"
            aria-label="Scale the numbers by totals or per match"
            className="flex items-center gap-0.5 rounded-full border border-text-primary/[0.05] bg-text-primary/[0.025] p-0.5"
          >
            {([false, true] as const).map((mode) => (
              <button
                key={String(mode)}
                type="button"
                aria-pressed={perMatch === mode}
                onClick={() => setPerMatch(mode)}
                className={`cursor-pointer rounded-full px-3 h-7 font-mono text-[11px] uppercase tracking-[1px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30 ${
                  perMatch === mode
                    ? "font-extrabold text-text-primary bg-text-primary/[0.07]"
                    : "font-semibold text-text-primary/35 hover:text-text-primary/65"
                }`}
              >
                {mode ? "Per match" : "Totals"}
              </button>
            ))}
          </div>

          <p className="font-mono text-[11px] text-text-primary/35">
            <span className={`font-bold ${GOOD}`}>▲</span> better than expected{" "}
            <span className="text-text-primary/20">·</span>{" "}
            <span className={`font-bold ${BAD}`}>▼</span> worse
          </p>
        </div>

        {/* Horizontal scroller. Everything that has to stay column-aligned
            lives inside it; the Show All button deliberately does not, so it
            stays put while the stats scroll. */}
        <div className="overflow-x-auto">
          {/* Group tier — names the two triples so six loose figures read as
              "attack" and "defence" instead. */}
          <div className="flex items-center pt-2.5 pb-1">
            <span className={`${COL.team} ${STICKY_BG}`} style={{ borderLeft: "3px solid transparent" }} />
            {/* w-42 (168px) = xgf 56 + gf 44 + ± 68 — each label centres on its triple. */}
            <span className="shrink-0 w-42 text-center font-mono text-[10px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
              Attack
            </span>
            <span className={`${RULE_STRONG} ${INSET_GROUP}`} />
            <span className="shrink-0 w-42 text-center font-mono text-[10px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
              Defence
            </span>
            <span className={`${RULE_SOFT} ${INSET_GROUP}`} />
            <span className={COL.diff} />
            <span className={COL.bar} />
          </div>

          {/* Column tier — every stat header is a sort control. */}
          <div className="flex items-center pb-2 border-b border-text-primary/[0.05]">
            <div
              className={`${COL.team} ${STICKY_BG} flex items-center gap-2.5`}
              style={{ borderLeft: "3px solid transparent" }}
            >
              <span className={`w-5 shrink-0 text-center ${LABEL}`}>#</span>
              <span className={LABEL}>Team</span>
            </div>
            <SortHeader col={COL.xgf} label="xGF" title="Expected goals for" k="xgf" sort={sort} onSort={onSort} />
            <SortHeader col={COL.gf} label="GF" title="Goals for" k="gf" sort={sort} onSort={onSort} />
            <SortHeader col={COL.dfor} label="±" title="Goals for minus expected — finishing" k="dfor" sort={sort} onSort={onSort} />
            <span className={`${RULE_STRONG} ${INSET_COLS}`} />
            <SortHeader col={COL.xga} label="xGA" title="Expected goals against" k="xga" sort={sort} onSort={onSort} />
            <SortHeader col={COL.ga} label="GA" title="Goals against" k="ga" sort={sort} onSort={onSort} />
            <SortHeader col={COL.dag} label="±" title="Goals against minus expected — goalkeeping and defending" k="dag" sort={sort} onSort={onSort} />
            <span className={`${RULE_SOFT} ${INSET_COLS}`} />
            <SortHeader col={COL.diff} label="xG Diff" title="Expected goals for minus against" k="diff" sort={sort} onSort={onSort} />
            <span className={COL.bar} />
          </div>

          {visible.map((m, i) => (
            <XgRow
              key={m.row.lens_team_id}
              m={m}
              rank={i + 1}
              perMatch={perMatch}
              maxAbsDiff={maxAbsDiff}
            />
          ))}
        </div>

        {/* Show more / less */}
        {hasMore && (
          <button
            onClick={() => setExpanded((v) => !v)}
            className="w-full py-2.5 cursor-pointer font-mono text-[11px] font-semibold text-text-primary/35 hover:text-text-primary/60 transition-colors border-t border-text-primary/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-primary/30"
          >
            {expanded ? "Show Less" : `Show All ${sorted.length} Teams`}
          </button>
        )}
      </div>
    </div>
  );
}

/** A sortable column header. `aria-pressed` + the caret give the sort state a
 *  non-colour indicator; the title spells the abbreviation out on hover. */
function SortHeader({
  col,
  label,
  title,
  k,
  sort,
  onSort,
}: {
  col: string;
  label: string;
  title: string;
  k: SortKey;
  sort: { key: SortKey; dir: "asc" | "desc" };
  onSort: (k: SortKey) => void;
}) {
  const active = sort.key === k;
  return (
    <div className={col}>
      <button
        type="button"
        title={title}
        aria-label={`Sort by ${title}`}
        aria-pressed={active}
        onClick={() => onSort(k)}
        className={`cursor-pointer font-mono text-[10px] uppercase tracking-[1px] transition-colors rounded-sm px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30 ${
          active
            ? "font-extrabold text-text-primary/70"
            : "font-semibold text-text-primary/25 hover:text-text-primary/55"
        }`}
      >
        {label}
        <span className="ml-0.5 inline-block w-1.5 text-[8px] align-middle">
          {active ? (sort.dir === "desc" ? "▼" : "▲") : ""}
        </span>
      </button>
    </div>
  );
}

/** Signed delta with a valence arrow. `good` says which sign is the happy one,
 *  which flips between the attacking and defensive columns. */
function Delta({ value, good, digits }: { value: number; good: boolean; digits: number }) {
  return (
    <span className={`font-mono text-[12px] font-bold tabular-nums ${good ? GOOD : BAD}`}>
      <span className="text-[9px] align-middle mr-0.5">{good ? "▲" : "▼"}</span>
      {value >= 0 ? "+" : "−"}
      {Math.abs(value).toFixed(digits)}
    </span>
  );
}

function XgRow({
  m,
  rank,
  perMatch,
  maxAbsDiff,
}: {
  m: Metric;
  rank: number;
  perMatch: boolean;
  maxAbsDiff: number;
}) {
  const { row } = m;
  const colour = row.colour_primary ?? "#555";
  const slug = row.normalized_name.replace(/ /g, "-");
  const xgDigits = perMatch ? 2 : 1;
  const goalDigits = perMatch ? 2 : 0;

  /* Half-track share, so a +30 and a −30 reach the same distance from centre. */
  const half = (Math.abs(m.diff) / maxAbsDiff) * 50;
  const positive = m.diff >= 0;

  return (
    <Link
      href={`/team/${slug}`}
      className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-primary/30"
    >
      <div className="flex items-center py-2.5 transition-colors hover:bg-text-primary/[0.025] border-b border-text-primary/[0.03]">
        {/* Rank + team — the pinned column. The colour bar rides on this cell
            rather than on the row, so it stays visible once the stats scroll. */}
        <div
          className={`${COL.team} ${STICKY_BG} flex items-center gap-2.5`}
          style={{ borderLeft: `3px solid ${colour}` }}
        >
          <span className="w-5 shrink-0 text-center font-mono text-[12px] font-black text-text-primary/35 tabular-nums">
            {rank}
          </span>
          {row.badge_url && (
            <Image src={row.badge_url} alt="" width={20} height={20} className="object-contain shrink-0" />
          )}
          <span className="text-[13px] font-bold text-text-primary/85 truncate">
            {row.team_name}
          </span>
        </div>

        {/* Attack */}
        <span className={`${COL.xgf} font-mono text-[12px] font-semibold text-text-primary/50 tabular-nums`}>
          {m.xgf.toFixed(xgDigits)}
        </span>
        <span className={`${COL.gf} font-mono text-[13px] font-bold text-text-primary/80 tabular-nums`}>
          {m.gf.toFixed(goalDigits)}
        </span>
        <span className={COL.dfor}>
          <Delta value={m.dfor} good={m.dfor >= 0} digits={xgDigits} />
        </span>

        <span className={`${RULE_STRONG} ${INSET_ROW}`} />

        {/* Defence — the sign convention inverts here: conceding fewer than
            expected (a negative ±) is the good outcome. */}
        <span className={`${COL.xga} font-mono text-[12px] font-semibold text-text-primary/50 tabular-nums`}>
          {m.xga.toFixed(xgDigits)}
        </span>
        <span className={`${COL.ga} font-mono text-[13px] font-bold text-text-primary/80 tabular-nums`}>
          {m.ga.toFixed(goalDigits)}
        </span>
        <span className={COL.dag}>
          <Delta value={m.dag} good={m.dag <= 0} digits={xgDigits} />
        </span>

        <span className={`${RULE_SOFT} ${INSET_ROW}`} />

        {/* xG Diff — the ranking metric */}
        <span
          className={`${COL.diff} font-mono text-[14px] font-black tabular-nums ${
            positive ? GOOD : BAD
          }`}
        >
          {positive ? "+" : "−"}
          {Math.abs(m.diff).toFixed(xgDigits)}
        </span>

        {/* Diverging bar — one shared, zero-centred scale across the whole
            league, in the team's own colour. Direction carries the sign, so
            colour is identity here, not meaning. */}
        <div className={COL.bar} aria-hidden="true">
          <div className="relative h-[8px] rounded-full bg-text-primary/[0.04] overflow-hidden">
            <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-text-primary/[0.14]" />
            <div
              className="absolute inset-y-0 rounded-full"
              style={{
                left: positive ? "50%" : `${50 - half}%`,
                width: `${half}%`,
                background: `${lightenIfVisible(colour)}cc`,
              }}
            />
          </div>
        </div>
      </div>
    </Link>
  );
}
