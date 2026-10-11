"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import type { MatchWithTeams, StandingsRow, TeamFixtureDetail } from "@/types/team";
import {
  applyFilters,
  buildRows,
  groupByMonth,
  headerStats,
  initials,
  matchSlug,
  nextMatchNote,
  type FixtureRow,
  type HeaderStats,
  type VenueFilter,
  type ViewFilter,
} from "./team-fixtures-model";

interface Props {
  matches: MatchWithTeams[];
  details: TeamFixtureDetail[];
  standings: StandingsRow[];
  teamName: string;
  /** Every name this club appears under across providers. */
  teamMatchNames: string[];
  seasonLabel: string;
  competitionName: string;
}

/**
 * FIXTURES — the team page's fixtures tab.
 *
 * THE BREAKPOINT IS THE CARD, NOT THE WINDOW. The design switches layout at
 * 560px of CARD width, which is the right unit: this card is full width on a
 * phone but shares the page with other things elsewhere. Done with container
 * queries rather than the ResizeObserver the design prototype used, because
 * this page is prerendered and cached, so a JS measurement would paint the
 * wrong layout on the first frame. Same reasoning as the pass and shot maps,
 * one level further in.
 *
 * The narrow layout is the DEFAULT and the wide one is the `@min-[560px]`
 * override, so if a container query ever fails to apply, it degrades to the
 * stacked layout rather than squeezing the three-column one into a phone.
 *
 * NO COUNTDOWN. The design had "in 9 days" on the next fixture. This page is
 * statically cached, so a server-rendered countdown is wrong the next morning
 * and we do not show stale numbers.
 *
 * The card surface stays translucent (white at 1.8%), so the club-colour
 * gradient behind the team page shows through it. The design's own near-black
 * page background is deliberately NOT carried over.
 */
export function TeamFixtures({
  matches,
  details,
  standings,
  teamName,
  teamMatchNames,
  seasonLabel,
  competitionName,
}: Props) {
  const [venue, setVenue] = useState<VenueFilter>("all");
  const [view, setView] = useState<ViewFilter>("all");
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(
    () => buildRows(matches, teamMatchNames, details),
    [matches, teamMatchNames, details],
  );

  const filtered = useMemo(() => applyFilters(rows, venue, view), [rows, venue, view]);
  const groups = useMemo(() => groupByMonth(filtered), [filtered]);
  const stats = useMemo(() => headerStats(rows), [rows]);

  const next = rows.find((r) => !r.played);
  const nextOpponent = next ? (next.isHome ? next.awayTeam : next.homeTeam) : null;
  const note = next && nextOpponent
    ? nextMatchNote(standings, teamMatchNames, nextOpponent)
    : null;

  if (rows.length === 0) return null;

  return (
    <div className="@container rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] overflow-hidden">
      {/* ─── Header ─── */}
      <div className="flex flex-wrap items-start gap-4 border-b border-white/[0.05] px-[14px] py-4 @min-[560px]:px-[18px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/35">
            Fixtures · {seasonLabel}
          </span>
          <span className="text-[18px] font-extrabold leading-tight text-white/90">
            {teamName}
          </span>
          <span className="text-[12px] text-white/40">
            {competitionName} · tap a result for the match story
          </span>
        </div>

        <SeasonShape stats={stats} />
      </div>

      {/* ─── Next fixture ─── */}
      {next && (
        <div className="mx-[14px] mt-[14px] rounded-xl border border-[#3D8BE8]/25 bg-gradient-to-br from-[#3D8BE8]/[0.12] to-[#3D8BE8]/[0.02] p-[14px] @min-[560px]:mx-[18px] @min-[560px]:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[5px] bg-[#3D8BE8] px-2 py-1 font-mono text-[9px] font-extrabold uppercase tracking-[0.12em] text-white">
              Next
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/60">
              {next.competition ?? competitionName} ·{" "}
              {next.date.toLocaleDateString("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
            </span>
          </div>

          {/* Narrow: one club per line, with the venue tag and the kickoff on
              the right, as the design has it. Stacking them around a floating
              "v" left the separator stranded on its own line. */}
          <div className="mt-3 flex flex-col gap-2.5 @min-[560px]:hidden">
            <div className="flex items-center gap-2.5">
              <Crest
                name={next.homeTeam}
                badge={next.homeBadge}
                colour={next.homeColour}
                size={28}
              />
              <span className="min-w-0 flex-1 truncate text-[16px] font-extrabold leading-tight text-white">
                {next.homeTeam}
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-white/40">
                Home
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <Crest
                name={next.awayTeam}
                badge={next.awayBadge}
                colour={next.awayColour}
                size={28}
              />
              <span className="min-w-0 flex-1 truncate text-[16px] font-extrabold leading-tight text-white">
                {next.awayTeam}
              </span>
              {next.kickoff && (
                <span className="font-mono text-[12px] font-extrabold text-white/70">
                  {next.kickoff}
                </span>
              )}
            </div>
          </div>

          {/* Wide: the two clubs face each other across the kickoff time. */}
          <div className="mt-3 hidden items-center gap-3 @min-[560px]:grid @min-[560px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <div className="flex min-w-0 items-center justify-end gap-2.5">
              <span className="truncate text-[18px] font-extrabold leading-tight text-white">
                {next.homeTeam}
              </span>
              <Crest
                name={next.homeTeam}
                badge={next.homeBadge}
                colour={next.homeColour}
                size={28}
              />
            </div>

            <span className="whitespace-nowrap font-mono text-[13px] font-bold text-white/40">
              {next.kickoff ?? "v"}
            </span>

            <div className="flex min-w-0 items-center gap-2.5">
              <Crest
                name={next.awayTeam}
                badge={next.awayBadge}
                colour={next.awayColour}
                size={28}
              />
              <span className="truncate text-[18px] font-extrabold leading-tight text-white">
                {next.awayTeam}
              </span>
            </div>
          </div>

          {note && (
            <p className="mt-3 text-[12px] leading-snug text-white/55">{note}</p>
          )}
        </div>
      )}

      {/* ─── Filters ─── */}
      <div className="flex flex-wrap items-center gap-2 px-[14px] py-3 @min-[560px]:px-[18px]">
        <div className="flex gap-1.5">
          {([["all", "All venues"], ["home", "Home"], ["away", "Away"]] as const).map(
            ([key, label]) => (
              <Chip key={key} on={venue === key} onClick={() => setVenue(key)}>
                {label}
              </Chip>
            ),
          )}
        </div>

        <div className="ml-auto flex w-full rounded-full border border-white/[0.08] bg-black/35 p-[3px] @min-[560px]:w-auto">
          {([["all", "All"], ["results", "Results"], ["upcoming", "Upcoming"]] as const).map(
            ([key, label]) => {
              const on = view === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView(key)}
                  aria-pressed={on}
                  className={`flex-1 whitespace-nowrap rounded-full px-3 py-[7px] text-[11px] font-semibold transition-colors @min-[560px]:flex-none ${
                    on ? "bg-white/10 text-white" : "text-white/45 hover:text-white/70"
                  }`}
                >
                  {label}
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* ─── List ─── */}
      <div className="flex flex-col px-[6px] pb-4 @min-[560px]:px-[10px]">
        {groups.length === 0 && (
          <p className="px-3 py-6 text-center text-[13px] text-white/40">
            No fixtures match this filter.
          </p>
        )}

        {groups.map((g) => (
          <div key={g.key}>
            <div className="flex items-center gap-2.5 px-2 pb-2 pt-4">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-white/40">
                {g.label}
              </span>
              <span className="h-px flex-1 bg-white/[0.05]" />
              {g.record && (
                <span className="whitespace-nowrap font-mono text-[9.5px] text-white/30">
                  {g.record}
                </span>
              )}
            </div>

            {g.rows.map((row) => (
              <FixtureRowCard
                key={row.lensMatchId}
                row={row}
                open={open === row.lensMatchId}
                onToggle={() =>
                  setOpen(open === row.lensMatchId ? null : row.lensMatchId)
                }
                competitionName={competitionName}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * The season as a shape, not as three more tiles.
 *
 * WHY NOT TILES. The page header directly above this card already shows
 * Scored and Conceded as mono tiles, so repeating them here in the same
 * treatment reads as the page stuttering. A proportion bar is a different
 * visual species: it answers "how has the season gone" in one glance, which
 * the tiles never did, and it cannot be confused with them.
 *
 * Segments are sized by count, so a 7-0-0 season is a solid green bar and a
 * scrappy one is visibly striped. Goals stay as quiet text rather than
 * competing numerals.
 */
function SeasonShape({ stats }: { stats: HeaderStats }) {
  const { wins, draws, losses } = stats;
  const total = wins + draws + losses;
  if (total === 0) return null;

  const segments: { key: string; n: number; colour: string }[] = [
    { key: "W", n: wins, colour: "#4caf50" },
    { key: "D", n: draws, colour: "rgba(255,255,255,0.3)" },
    { key: "L", n: losses, colour: "#f44336" },
  ];

  return (
    <div className="flex w-full min-w-0 flex-col gap-2 @min-[560px]:w-[220px]">
      <div
        className="flex h-[6px] w-full overflow-hidden rounded-full bg-white/[0.06]"
        role="img"
        aria-label={`${wins} wins, ${draws} draws, ${losses} losses from ${total}`}
      >
        {segments
          .filter((s) => s.n > 0)
          .map((s) => (
            <span
              key={s.key}
              style={{ flexGrow: s.n, background: s.colour }}
              className="h-full"
            />
          ))}
      </div>

      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-[11px] tabular-nums text-white/70">
          <span className="text-[#6fd174]">{wins}W</span>{" "}
          <span className="text-white/45">{draws}D</span>{" "}
          <span className="text-[#f2776c]">{losses}L</span>
        </span>
        <span className="whitespace-nowrap text-[11px] text-white/40">
          {stats.scored} scored · {stats.conceded} conceded
        </span>
      </div>
    </div>
  );
}

/**
 * A club's crest, or its initials on a disc in the club colour.
 *
 * The design used initials everywhere because the prototype had no images.
 * We have `badge_url`, so the crest is the default and the disc is only the
 * fallback.
 */
function Crest({
  name,
  badge,
  colour,
  size,
}: {
  name: string;
  badge: string | null;
  colour: string | null;
  size: number;
}) {
  if (badge) {
    return (
      <Image
        src={badge}
        alt={name}
        width={size}
        height={size}
        className="shrink-0 object-contain"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-mono font-extrabold text-white"
      style={{
        width: size,
        height: size,
        background: colour ?? "rgba(255,255,255,0.12)",
        fontSize: Math.round(size * 0.36),
      }}
    >
      {initials(name)}
    </span>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`whitespace-nowrap rounded-full border px-3 py-[7px] text-[11px] font-semibold transition-colors ${
        on
          ? "border-white/[0.16] bg-white/[0.08] text-white"
          : "border-white/[0.06] text-white/55 hover:border-white/[0.18]"
      }`}
    >
      {children}
    </button>
  );
}

const RESULT_STYLE: Record<"W" | "D" | "L", string> = {
  W: "bg-[rgba(76,175,80,0.2)] text-[#6fd174]",
  D: "bg-[rgba(255,193,7,0.16)] text-[#f5cc55]",
  L: "bg-[rgba(244,67,54,0.18)] text-[#f2776c]",
};

function FixtureRowCard({
  row,
  open,
  onToggle,
  competitionName,
}: {
  row: FixtureRow;
  open: boolean;
  onToggle: () => void;
  competitionName: string;
}) {
  const meta = `${row.competition ?? competitionName} · ${row.isHome ? "Home" : "Away"}`;
  const dateLabel = row.date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    weekday: "short",
  });

  // Only a played match has anything to open.
  const expandable = row.played && row.detail !== null;

  return (
    <div
      className={`flex flex-col rounded-[9px] border transition-colors ${
        open ? "border-white/[0.08] bg-white/[0.035]" : "border-transparent"
      }`}
    >
      {/* A PLAYED match opens in place; an UPCOMING one has nothing to open,
          so the whole row is a link to its match page. Both end up at
          /match/[slug] eventually: the expanded panel carries the same link.
          The slug is home-vs-away-date, never the lens id. */}
      {expandable ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="w-full cursor-pointer rounded-[9px] p-2.5 text-left transition-colors hover:bg-white/[0.025]"
        >
        {/* Narrow: the fixture stacks, and the result sits in its own column
            beside it, vertically centred. The chip belongs to the whole row,
            not to the date line it was previously tucked into. */}
        <div className="grid grid-cols-[minmax(0,1fr)_26px] items-center gap-2.5 @min-[560px]:hidden">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold text-white/60">{dateLabel}</span>
              <span className="h-[3px] w-[3px] rounded-full bg-white/25" />
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-white/35">
                {meta}
              </span>
            </div>

            <ClubLine
              name={row.homeTeam}
              badge={row.homeBadge}
              colour={row.homeColour}
              score={row.homeScore}
              strong={row.isHome}
              fallback={row.kickoff}
            />
            <ClubLine
              name={row.awayTeam}
              badge={row.awayBadge}
              colour={row.awayColour}
              score={row.awayScore}
              strong={!row.isHome}
              fallback={null}
            />
          </div>

          <span className="justify-self-end">
            {row.result && (
              <span
                className={`flex h-[22px] min-w-[22px] items-center justify-center rounded-md px-1.5 font-mono text-[10px] font-extrabold ${RESULT_STYLE[row.result]}`}
              >
                {row.result}
              </span>
            )}
          </span>
        </div>

        {/* Wide: date column, the fixture, then the result chip. */}
        <div className="hidden items-center gap-2.5 @min-[560px]:grid @min-[560px]:grid-cols-[96px_minmax(0,1fr)_34px]">
          <div className="flex flex-col gap-1">
            <span className="whitespace-nowrap font-mono text-[11px] font-bold text-white/75">
              {dateLabel}
            </span>
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-white/35">
              {meta}
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_70px_minmax(0,1fr)] items-center gap-3">
            <div className="flex min-w-0 items-center justify-end gap-2.5">
              <span
                className={`truncate text-[13px] leading-tight ${
                  row.isHome ? "font-bold text-white" : "font-medium text-white/70"
                }`}
              >
                {row.homeTeam}
              </span>
              <Crest name={row.homeTeam} badge={row.homeBadge} colour={row.homeColour} size={20} />
            </div>

            <span
              className={`text-center font-mono font-black ${
                row.played ? "text-[15px] text-white" : "text-[12px] text-white/40"
              }`}
            >
              {row.played ? `${row.homeScore} – ${row.awayScore}` : (row.kickoff ?? "")}
            </span>

            <div className="flex min-w-0 items-center gap-2.5">
              <Crest name={row.awayTeam} badge={row.awayBadge} colour={row.awayColour} size={20} />
              <span
                className={`truncate text-[13px] leading-tight ${
                  row.isHome ? "font-medium text-white/70" : "font-bold text-white"
                }`}
              >
                {row.awayTeam}
              </span>
            </div>
          </div>

          <span className="justify-self-end">
            {row.result && (
              <span
                className={`flex h-[22px] min-w-[22px] items-center justify-center rounded-md px-1.5 font-mono text-[10px] font-extrabold ${RESULT_STYLE[row.result]}`}
              >
                {row.result}
              </span>
            )}
          </span>
        </div>
        </button>
      ) : (
        <Link
          href={`/match/${matchSlug(row)}`}
          className="block w-full rounded-[9px] p-2.5 text-left transition-colors hover:bg-white/[0.025]"
        >
        {/* Narrow: the fixture stacks, and the result sits in its own column
            beside it, vertically centred. The chip belongs to the whole row,
            not to the date line it was previously tucked into. */}
        <div className="grid grid-cols-[minmax(0,1fr)_26px] items-center gap-2.5 @min-[560px]:hidden">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold text-white/60">{dateLabel}</span>
              <span className="h-[3px] w-[3px] rounded-full bg-white/25" />
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-white/35">
                {meta}
              </span>
            </div>

            <ClubLine
              name={row.homeTeam}
              badge={row.homeBadge}
              colour={row.homeColour}
              score={row.homeScore}
              strong={row.isHome}
              fallback={row.kickoff}
            />
            <ClubLine
              name={row.awayTeam}
              badge={row.awayBadge}
              colour={row.awayColour}
              score={row.awayScore}
              strong={!row.isHome}
              fallback={null}
            />
          </div>

          <span className="justify-self-end">
            {row.result && (
              <span
                className={`flex h-[22px] min-w-[22px] items-center justify-center rounded-md px-1.5 font-mono text-[10px] font-extrabold ${RESULT_STYLE[row.result]}`}
              >
                {row.result}
              </span>
            )}
          </span>
        </div>

        {/* Wide: date column, the fixture, then the result chip. */}
        <div className="hidden items-center gap-2.5 @min-[560px]:grid @min-[560px]:grid-cols-[96px_minmax(0,1fr)_34px]">
          <div className="flex flex-col gap-1">
            <span className="whitespace-nowrap font-mono text-[11px] font-bold text-white/75">
              {dateLabel}
            </span>
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-white/35">
              {meta}
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_70px_minmax(0,1fr)] items-center gap-3">
            <div className="flex min-w-0 items-center justify-end gap-2.5">
              <span
                className={`truncate text-[13px] leading-tight ${
                  row.isHome ? "font-bold text-white" : "font-medium text-white/70"
                }`}
              >
                {row.homeTeam}
              </span>
              <Crest name={row.homeTeam} badge={row.homeBadge} colour={row.homeColour} size={20} />
            </div>

            <span
              className={`text-center font-mono font-black ${
                row.played ? "text-[15px] text-white" : "text-[12px] text-white/40"
              }`}
            >
              {row.played ? `${row.homeScore} – ${row.awayScore}` : (row.kickoff ?? "")}
            </span>

            <div className="flex min-w-0 items-center gap-2.5">
              <Crest name={row.awayTeam} badge={row.awayBadge} colour={row.awayColour} size={20} />
              <span
                className={`truncate text-[13px] leading-tight ${
                  row.isHome ? "font-medium text-white/70" : "font-bold text-white"
                }`}
              >
                {row.awayTeam}
              </span>
            </div>
          </div>

          <span className="justify-self-end">
            {row.result && (
              <span
                className={`flex h-[22px] min-w-[22px] items-center justify-center rounded-md px-1.5 font-mono text-[10px] font-extrabold ${RESULT_STYLE[row.result]}`}
              >
                {row.result}
              </span>
            )}
          </span>
        </div>
        </Link>
      )}

      {open && row.detail && <FixtureDetail row={row} />}
    </div>
  );
}

function ClubLine({
  name,
  badge,
  colour,
  score,
  strong,
  fallback,
}: {
  name: string;
  badge: string | null;
  colour: string | null;
  score: number | null;
  strong: boolean;
  fallback: string | null;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Crest name={name} badge={badge} colour={colour} size={20} />
      <span
        className={`min-w-0 flex-1 truncate text-[13px] leading-tight ${
          strong ? "font-bold text-white" : "font-medium text-white/70"
        }`}
      >
        {name}
      </span>
      <span className="font-mono text-[13px] font-black text-white">
        {score !== null ? score : (fallback ?? "")}
      </span>
    </div>
  );
}

/** Goalscorers and the three tiles, for a played match. */
function FixtureDetail({ row }: { row: FixtureRow }) {
  const d = row.detail!;
  const homeGoals = d.goals.filter((g) => g.side === "home");
  const awayGoals = d.goals.filter((g) => g.side === "away");

  const tiles: { label: string; home: string; away: string }[] = [];
  if (d.possession_home !== null && d.possession_away !== null) {
    tiles.push({
      label: "Possession",
      home: `${Math.round(d.possession_home)}%`,
      away: `${Math.round(d.possession_away)}%`,
    });
  }
  tiles.push({ label: "Shots", home: String(d.shots_home), away: String(d.shots_away) });
  if (d.xg_home !== null && d.xg_away !== null) {
    tiles.push({
      label: "xG",
      home: Number(d.xg_home).toFixed(1),
      away: Number(d.xg_away).toFixed(1),
    });
  }

  return (
    <div className="flex flex-col gap-3 px-3 pb-3.5 pt-1">
      {(homeGoals.length > 0 || awayGoals.length > 0) && (
        <div className="grid grid-cols-2 gap-3 border-t border-white/[0.05] pt-2.5">
          <GoalList goals={homeGoals} align="left" />
          <GoalList goals={awayGoals} align="right" />
        </div>
      )}

      <div className="grid grid-cols-3 gap-1.5">
        {tiles.map((t) => (
          <div
            key={t.label}
            className="flex min-w-0 flex-col items-center gap-1.5 overflow-hidden rounded-[7px] bg-black/30 px-1.5 py-2.5"
          >
            <span className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span
                className={`font-mono text-[14px] font-black ${
                  row.isHome ? "text-[#3D8BE8]" : "text-white/75"
                }`}
              >
                {t.home}
              </span>
              <span className="font-mono text-[10px] text-white/25">–</span>
              <span
                className={`font-mono text-[14px] font-black ${
                  row.isHome ? "text-white/75" : "text-[#3D8BE8]"
                }`}
              >
                {t.away}
              </span>
            </span>
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-white/35">
              {t.label}
            </span>
          </div>
        ))}
      </div>

      <Link
        href={`/match/${matchSlug(row)}`}
        className="self-start font-mono text-[10px] uppercase tracking-[0.12em] text-orange-500 hover:underline"
      >
        Full match story
      </Link>
    </div>
  );
}

function GoalList({
  goals,
  align,
}: {
  goals: { minute: number; player_name: string | null; is_own_goal: boolean }[];
  align: "left" | "right";
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${align === "right" ? "items-end text-right" : ""}`}>
      {goals.map((g, i) => (
        <span key={i} className="text-[12px] font-medium leading-snug text-white/75">
          {g.player_name ?? "Unknown"} {g.minute}&apos;
          {g.is_own_goal && <span className="text-white/40"> (OG)</span>}
        </span>
      ))}
    </div>
  );
}
