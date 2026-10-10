"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import type { FormTableRow, StandingsRow } from "@/types/team";
import {
  buildTable,
  expansionTiles,
  nearSlice,
  progressLabel,
  startsBand,
  type FormLetter,
  type TableRow,
  type TableView,
  type Zone,
} from "./team-standings-model";
import { initials } from "./team-fixtures-model";

interface Props {
  standings: StandingsRow[];
  formTable: FormTableRow[];
  teamId: string;
  teamName: string;
  seasonLabel: string;
  competitionName: string;
}

/**
 * STANDINGS - the team page's league table.
 *
 * Built to the same rules as the fixtures tab next door, for the same reasons:
 *
 * THE BREAKPOINT IS THE CARD, not the window, so it is a container query. And
 * the layout is FLEX, not the design prototype's computed grid template:
 * columns appear and disappear with width and with the view, and a hidden grid
 * cell takes its track with it, so the header and the body would drift apart.
 * Flex cells with fixed widths cannot drift.
 *
 * NARROW IS THE DEFAULT and wide is the `@min-[560px]` override, so a failed
 * container query degrades to three columns on a phone rather than squeezing
 * eight into it.
 *
 * The card surface stays translucent, letting the club-colour gradient behind
 * the team page through. The prototype's near-black background is deliberately
 * not carried over.
 */
export function TeamStandings({
  standings,
  formTable,
  teamId,
  teamName,
  seasonLabel,
  competitionName,
}: Props) {
  const [view, setView] = useState<TableView>("full");
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(
    () => buildTable(standings, formTable, teamId),
    [standings, formTable, teamId],
  );

  const focusName = useMemo(
    () => rows.find((r) => r.isFocus)?.name ?? teamName,
    [rows, teamName],
  );

  const shown = useMemo(
    () => (view === "near" ? nearSlice(rows, teamId) : rows),
    [rows, view, teamId],
  );

  if (rows.length === 0) return null;

  const total = rows.length;
  const progress = progressLabel(rows);
  const hasFocus = rows.some((r) => r.isFocus);
  const columns = COLUMNS[view === "form" ? "form" : "full"];

  const views: [TableView, string][] = [
    ["full", "Table"],
    ["form", "Form"],
    ...(hasFocus ? ([["near", "Near"]] as [TableView, string][]) : []),
  ];

  return (
    <div className="@container rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] overflow-hidden">
      {/* Header */}
      <div className="flex flex-col gap-3.5 border-b border-white/[0.05] px-[14px] py-4 @min-[560px]:px-[18px]">
        <div className="flex flex-col gap-[5px]">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/35">
            Standings · {seasonLabel}
          </span>
          <span className="text-[18px] font-extrabold leading-tight text-white/90">
            League table
          </span>
          <span className="text-[12px] text-white/40">
            {competitionName}
            {progress ? ` · ${progress}` : ""} · tap a club for its form
          </span>
        </div>

        <div className="flex w-full rounded-full border border-white/[0.08] bg-black/35 p-[3px] @min-[560px]:w-auto @min-[560px]:self-start">
          {views.map(([key, label]) => {
            const on = view === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setView(key);
                  setOpen(null);
                }}
                aria-pressed={on}
                className={`flex-1 whitespace-nowrap rounded-full px-3 py-[7px] text-[11px] font-semibold transition-colors @min-[560px]:flex-none ${
                  on ? "bg-white/10 text-white" : "text-white/45 hover:text-white/70"
                }`}
              >
                {/* The third tab names the club when there is room for it,
                    and says "Near" when there is not. Initials were worse
                    than both: "FC Barcelona" reduces to "FB". */}
                {key === "near" ? (
                  <>
                    <span className="@min-[560px]:hidden">Near</span>
                    <span className="hidden @min-[560px]:inline">
                      Around {focusName}
                    </span>
                  </>
                ) : (
                  label
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Column heads */}
      <div className="flex items-center gap-2 border-b border-white/[0.04] px-[10px] py-2 @min-[560px]:px-[14px]">
        <span className="w-[22px] shrink-0" />
        <span className="min-w-0 flex-1 font-mono text-[9px] uppercase tracking-[0.18em] text-white/25">
          Club
        </span>
        {columns.map((c) => (
          <span
            key={c.key}
            className={`${NUM_W} shrink-0 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-white/25 ${
              c.narrow ? "" : "hidden @min-[560px]:block"
            }`}
          >
            {c.label}
          </span>
        ))}
        {view === "form" && (
          <span
            className={`${FORM_W} shrink-0 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-white/25`}
          >
            Last 5
          </span>
        )}
      </div>

      {/* Rows */}
      <div className="flex flex-col px-[6px] pb-1 pt-1 @min-[560px]:px-[10px]">
        {shown.map((row) => (
          <Row
            key={row.id}
            row={row}
            rows={rows}
            total={total}
            columns={columns}
            showForm={view === "form"}
            banded={view !== "near"}
            open={open === row.id}
            onToggle={() => setOpen(open === row.id ? null : row.id)}
            focusName={focusName}
          />
        ))}
      </div>

      {/* Legend */}
      <div className="flex flex-col gap-2 border-t border-white/[0.05] px-[14px] py-3 @min-[560px]:px-[18px]">
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {LEGEND.map((l) => (
            <span key={l.zone} className="flex items-center gap-1.5">
              <span
                className="h-[7px] w-[7px] rounded-full"
                style={{ background: ZONE_COLOUR[l.zone] }}
              />
              <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-white/35">
                {l.label}
              </span>
            </span>
          ))}
        </div>
        <p className="text-[10.5px] leading-snug text-white/30">
          Fifth is a Champions League place only when the league takes one of
          UEFA&apos;s two performance spots, as England and Spain both did for
          2026/27. That is settled in May.
        </p>
      </div>
    </div>
  );
}

/* Column definitions */

interface Column {
  key: "p" | "w" | "d" | "l" | "gf" | "ga" | "gd" | "pts";
  label: string;
  /** Shown on a narrow card too. The rest are wide only. */
  narrow: boolean;
}

/**
 * The Form view drops the goal columns to make room for the strip, exactly as
 * the design does: on a phone it keeps Points alone beside the five chips,
 * because that is all that fits without the numbers colliding.
 */
const COLUMNS: Record<"full" | "form", Column[]> = {
  full: [
    { key: "p", label: "P", narrow: true },
    { key: "w", label: "W", narrow: false },
    { key: "d", label: "D", narrow: false },
    { key: "l", label: "L", narrow: false },
    { key: "gf", label: "GF", narrow: false },
    { key: "ga", label: "GA", narrow: false },
    { key: "gd", label: "GD", narrow: true },
    { key: "pts", label: "Pts", narrow: true },
  ],
  form: [
    { key: "p", label: "P", narrow: false },
    { key: "gd", label: "GD", narrow: false },
    { key: "pts", label: "Pts", narrow: true },
  ],
};

const NUM_W = "w-7 @min-[560px]:w-[30px]";
const FORM_W = "w-[92px] @min-[560px]:w-[104px]";

const ZONE_COLOUR: Record<Zone, string> = {
  ucl: "#3D8BE8",
  /* The fifth place depends on UEFA's performance spot, so it is drawn in the
     same blue at lower strength. See the note in the model. */
  uclEps: "rgba(61,139,232,0.5)",
  uel: "#F2A33A",
  uecl: "#9AD14B",
  relegation: "#F0584A",
};

/** The legend groups both blues under one entry; the footnote does the rest. */
const LEGEND: { zone: Zone; label: string }[] = [
  { zone: "ucl", label: "Champions League" },
  { zone: "uel", label: "Europa League" },
  { zone: "uecl", label: "Conference League" },
  { zone: "relegation", label: "Relegation" },
];

const FORM_STYLE: Record<FormLetter, { bg: string; fg: string }> = {
  W: { bg: "rgba(76,175,80,0.2)", fg: "#6fd174" },
  D: { bg: "rgba(255,193,7,0.16)", fg: "#f5cc55" },
  L: { bg: "rgba(244,67,54,0.18)", fg: "#f2776c" },
};

function cellValue(row: TableRow, key: Column["key"]): string {
  switch (key) {
    case "p":
      return String(row.played);
    case "w":
      return String(row.won);
    case "d":
      return String(row.drawn);
    case "l":
      return String(row.lost);
    case "gf":
      return String(row.gf);
    case "ga":
      return String(row.ga);
    case "gd":
      return row.gd > 0 ? `+${row.gd}` : String(row.gd);
    case "pts":
      return String(row.points);
  }
}

/* One club */

function Row({
  row,
  rows,
  total,
  columns,
  showForm,
  banded,
  open,
  onToggle,
  focusName,
}: {
  row: TableRow;
  rows: TableRow[];
  total: number;
  columns: Column[];
  showForm: boolean;
  banded: boolean;
  open: boolean;
  onToggle: () => void;
  focusName: string;
}) {
  const colour = row.colour ?? "#8a8a8a";

  /* The focus club is tinted in its OWN colour rather than the design's blue:
     the team page is club-coloured throughout, and blue here would also read
     as the Champions League stripe. */
  const surface = row.isFocus
    ? { background: `${colour}1a`, borderColor: `${colour}59` }
    : open
      ? {
          background: "rgba(255,255,255,0.04)",
          borderColor: "rgba(255,255,255,0.08)",
        }
      : { background: "transparent", borderColor: "transparent" };

  return (
    <div
      className={`flex flex-col rounded-[9px] border transition-colors ${
        banded && startsBand(row.position, total) ? "mt-1.5" : ""
      }`}
      style={surface}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="relative flex w-full cursor-pointer items-center gap-2 rounded-[9px] px-1 py-[9px] text-left transition-colors hover:bg-white/[0.025] @min-[560px]:px-2"
      >
        {/* Zone stripe */}
        <span
          className="absolute left-0 top-[7px] bottom-[7px] w-[3px] rounded-full"
          style={{ background: row.zone ? ZONE_COLOUR[row.zone] : "transparent" }}
        />

        <span
          className={`w-[22px] shrink-0 pl-[7px] font-mono text-[11px] font-bold tabular-nums ${
            row.isFocus ? "text-white/80" : "text-white/40"
          }`}
        >
          {row.position}
        </span>

        <span className="flex min-w-0 flex-1 items-center gap-2">
          <Crest name={row.name} badge={row.badge} colour={row.colour} />
          <span
            className={`min-w-0 truncate text-[13px] font-semibold ${
              row.isFocus ? "text-white" : "text-white/80"
            }`}
          >
            {row.name}
          </span>
        </span>

        {columns.map((c) => (
          <span
            key={c.key}
            className={`${NUM_W} shrink-0 text-right font-mono tabular-nums ${
              c.narrow ? "" : "hidden @min-[560px]:block"
            } ${
              c.key === "pts"
                ? "text-[12.5px] font-black text-white"
                : c.key === "gd" && row.gd < 0
                  ? "text-[11.5px] text-[rgba(242,119,108,0.85)]"
                  : "text-[11.5px] text-white/55"
            }`}
          >
            {cellValue(row, c.key)}
          </span>
        ))}

        {showForm && (
          <span className={`${FORM_W} flex shrink-0 justify-end gap-[3px]`}>
            {row.form.length > 0 ? (
              row.form.map((r, i) => <FormChip key={i} letter={r} size={16} />)
            ) : (
              <span className="font-mono text-[10px] text-white/20">no form</span>
            )}
          </span>
        )}
      </button>

      {open && <Expansion row={row} rows={rows} focusName={focusName} />}
    </div>
  );
}

/**
 * What a row opens to: the three numbers, the form strip spelled out, and the
 * way through to the club's own page.
 *
 * THE LINK IS AN EXPLICIT TARGET, not a second tap anywhere on the row. Once a
 * row is open, the obvious meaning of tapping it again is "close this", so
 * navigating on that tap would fire exactly when someone meant the opposite.
 * Same shape as the fixtures tab's "Full match story" link.
 */
function Expansion({
  row,
  rows,
  focusName,
}: {
  row: TableRow;
  rows: TableRow[];
  focusName: string;
}) {
  const tiles = expansionTiles(row, rows, focusName);

  return (
    <div className="flex flex-col gap-3 border-t border-white/[0.05] px-3 pb-3.5 pt-3">
      <div className="flex flex-wrap gap-1.5">
        {tiles.map((t) => (
          <div
            key={t.label}
            className="flex min-w-0 flex-[1_1_90px] flex-col items-center gap-1.5 overflow-hidden rounded-[7px] bg-black/30 px-1.5 py-2.5"
          >
            <span
              className={`whitespace-nowrap font-mono text-[14px] font-black ${
                t.accent ? "text-[#3D8BE8]" : "text-white/85"
              }`}
            >
              {t.value}
            </span>
            {/* Wraps rather than truncates: "Gap to FC Barcelona" is the
                whole point of the tile, and "Gap to FC Ba..." is not. */}
            <span className="max-w-full text-balance text-center font-mono text-[9px] uppercase leading-tight tracking-[0.1em] text-white/35">
              {t.label}
            </span>
          </div>
        ))}
      </div>

      {row.form.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/30">
            Last {row.form.length} · oldest to newest
          </span>
          <span className="flex gap-[4px]">
            {row.form.map((r, i) => (
              <FormChip key={i} letter={r} size={18} />
            ))}
          </span>
        </div>
      )}

      <Link
        href={row.href}
        className="flex items-center gap-2 self-start rounded-full border border-white/[0.08] bg-white/[0.04] py-1.5 pl-1.5 pr-3 font-mono text-[10px] uppercase tracking-[0.12em] text-white/75 transition-colors hover:border-white/20 hover:text-white"
      >
        <Crest name={row.name} badge={row.badge} colour={row.colour} />
        View {row.name}
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden>
          <path
            d="M6 4l4 4-4 4"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </Link>
    </div>
  );
}

function FormChip({ letter, size }: { letter: FormLetter; size: number }) {
  const s = FORM_STYLE[letter];
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[4px] font-mono font-extrabold"
      style={{
        width: size,
        height: size,
        background: s.bg,
        color: s.fg,
        fontSize: Math.round(size * 0.58),
      }}
    >
      {letter}
    </span>
  );
}

/**
 * The club's crest, or its initials on a disc in the club colour.
 *
 * The design showed letter placeholders because the prototype had no images.
 * We have `badge_url`, so the crest is the default and the disc is the
 * fallback. One size only (20px): the fixtures tab learned that every extra
 * crest size is another cold miss in the image optimiser.
 */
function Crest({
  name,
  badge,
  colour,
}: {
  name: string;
  badge: string | null;
  colour: string | null;
}) {
  if (badge) {
    return (
      <Image
        src={badge}
        alt=""
        width={20}
        height={20}
        className="h-5 w-5 shrink-0 object-contain"
      />
    );
  }
  return (
    <span
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[7px] font-extrabold text-white"
      style={{ background: colour ?? "rgba(255,255,255,0.12)" }}
    >
      {initials(name)}
    </span>
  );
}
