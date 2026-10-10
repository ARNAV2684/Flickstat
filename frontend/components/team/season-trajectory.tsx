"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import type {
  LeagueRace,
  StandingsRow,
  TeamTrajectoryPoint,
} from "@/types/team";
import type { FixtureRow } from "./team-fixtures-model";
import { matchSlug } from "./team-fixtures-model";
import {
  atThisRate,
  buildCards,
  chips,
  headline,
  ordinal,
  pointsExtent,
  positionExtent,
  seasonLength,
  series,
  signed,
  type Card,
  type ChartView,
  type Series,
} from "./season-trajectory-model";

interface Props {
  points: TeamTrajectoryPoint[];
  race: LeagueRace;
  /** The next few unplayed fixtures, already shaped by the fixtures model. */
  upcoming: FixtureRow[];
  standings: StandingsRow[];
  teamName: string;
  teamColour: string;
  teamMatchNames: string[];
  seasonLabel: string;
  competitionName: string;
}

/**
 * SEASON TRAJECTORY — the analytics tab's opening card.
 *
 * Built to the same rules as the fixtures and standings tabs:
 *
 * THE BREAKPOINT IS THE CARD, not the window, so it is a container query, and
 * the chart is rendered TWICE at two viewBox heights rather than measured in
 * JS. A phone needs a taller plot to keep six lines apart, and this page is
 * prerendered and cached, so a measurement would paint the wrong one on the
 * first frame. Two SVGs of six paths each is cheaper than that mistake.
 *
 * NO INVENTED NUMBERS. The design carried three dashed "pace" reference lines
 * (title 86, top four 66, survival 40) and damped its projection by 0.9. Both
 * are editorial constants we cannot derive: one completed season sits in the
 * database and none at all for LaLiga. They are gone, and what remains is
 * arithmetic the card can show its working for.
 *
 * NO CAPTIONS. Each match card in the design had a written line under it.
 * There is no such column and no honest way to generate one.
 */
export function SeasonTrajectory({
  points,
  race,
  upcoming,
  standings,
  teamName,
  teamColour,
  teamMatchNames,
  seasonLabel,
  competitionName,
}: Props) {
  const [view, setView] = useState<ChartView>("race");
  /* HOVER AND PINNED ARE SEPARATE, and that is the whole fix for touch.
     With one piece of state driven by both mouseenter and click, a tap fired
     mouseenter (which browsers synthesise for touch), then the click saw the
     club already lit and toggled it straight back off, so nothing ever stayed
     highlighted on a phone. A tap now PINS a club until it is tapped again,
     and hover is only a desktop preview on top of that. */
  const [pinned, setPinned] = useState<string | null>(null);
  const [hoverTeam, setHoverTeam] = useState<string | null>(null);
  const team = hoverTeam ?? pinned;
  const [sel, setSel] = useState<number | null>(null);

  const cards = useMemo(
    () => buildCards(points, upcoming, matchSlug),
    [points, upcoming],
  );

  const played = points.length;
  const selected = sel ?? played;
  const total = seasonLength(standings);
  const rate = atThisRate(points, total);

  const lines = useMemo(() => series(race, view), [race, view]);
  const tags = useMemo(() => {
    const next = upcoming[0];
    const opponent = next ? (next.isHome ? next.awayTeam : next.homeTeam) : null;
    return chips(points, standings, teamMatchNames, opponent);
  }, [points, standings, teamMatchNames, upcoming]);

  const sentence = useMemo(() => headline(points), [points]);

  const highlighted = useMemo(() => {
    if (!team) return null;
    const line = lines.find((l) => l.id === team);
    if (!line) return null;
    const club = race.teams.find((t) => t.lens_team_id === team);
    return { name: line.name, last: line.last, points: club?.points ?? line.last };
  }, [team, lines, race.teams]);

  // The top four as it stood after the selected game. An upcoming card has no
  // table of its own, so it shows the one the club goes into the match with.
  const snapshot = useMemo(() => {
    const game = Math.min(selected, played);
    return (
      race.snapshots.find((s) => s.game_no === game) ??
      race.snapshots[race.snapshots.length - 1] ??
      null
    );
  }, [race.snapshots, selected, played]);

  if (points.length === 0) return null;

  const last = points[points.length - 1];

  /* pb-9 plus the last panel's own 14px margin clears the ~48px strip
     Shareable needs along the bottom: the share button sits inside this
     card's bottom-right corner, and the export draws a watermark on the
     left. Same reservation as press-height-table, sized for the margin. */
  return (
    <div className="@container rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] overflow-hidden pb-9">
      {/* Header */}
      <div className="flex flex-wrap items-start gap-4 border-b border-white/[0.05] px-[14px] py-4 @min-[560px]:px-[18px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/35">
            Season story · {seasonLabel}
          </span>
          <span className="text-[18px] font-extrabold leading-tight text-white/90">
            {teamName}
          </span>
          <span className="text-[12px] text-white/40">
            {competitionName} · {played}
            {total ? ` of ${total}` : ""} played
          </span>
        </div>

        <div className="flex gap-4 @min-[560px]:gap-5">
          <Stat value={ordinal(last.position)} label="Now" colour={teamColour} />
          <Stat value={String(last.points)} label="Points" />
          {rate !== null && <Stat value={String(rate)} label="At this rate" />}
        </div>
      </div>

      {/* The sentence, and the facts behind it */}
      <div className="flex flex-col gap-2 px-[14px] pt-4 @min-[560px]:px-[18px]">
        {sentence && (
          <p className="text-[20px] font-extrabold leading-[1.15] tracking-[-0.3px] text-white @min-[560px]:text-[26px]">
            {sentence}
          </p>
        )}
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <span
              key={t}
              className="whitespace-nowrap rounded-full border border-white/[0.06] bg-white/[0.04] px-[9px] py-[5px] text-[11px] font-medium text-white/65"
            >
              {t}
            </span>
          ))}
        </div>
      </div>

      {/* View toggle */}
      <div className="flex flex-wrap items-center gap-2.5 px-[14px] pb-2 pt-3.5 @min-[560px]:px-[18px]">
        <div className="flex rounded-full border border-white/[0.08] bg-black/35 p-[3px]">
          {([["race", "Title race"], ["pace", "Points pace"]] as const).map(
            ([key, label]) => {
              const on = view === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setView(key);
                    setPinned(null);
                    setHoverTeam(null);
                  }}
                  aria-pressed={on}
                  className={`whitespace-nowrap rounded-full px-[13px] py-[7px] text-[11px] font-semibold transition-colors ${
                    on ? "bg-white/10 text-white" : "text-white/45 hover:text-white/70"
                  }`}
                >
                  {label}
                </button>
              );
            },
          )}
        </div>
        {/* WHO IS LIT. The end labels are crests, so when a club is
            highlighted this line says which one and where it stands. Without
            it you can follow a line without knowing whose it is. */}
        {highlighted ? (
          <span className="ml-auto flex items-center gap-2 text-[11px]">
            <span className="font-semibold text-white">{highlighted.name}</span>
            <span className="font-mono text-[10px] text-white/45">
              {view === "race"
                ? `${ordinal(highlighted.last)} · ${highlighted.points} pts`
                : `${highlighted.last} pts`}
            </span>
          </span>
        ) : (
          <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-white/30">
            {view === "race" ? "Tap a club to follow it" : "Points after each game"}
          </span>
        )}
      </div>

      {/* Chart. Two heights, no measurement: see the note at the top. */}
      <div className="px-[14px] pb-2 @min-[560px]:px-[18px]">
        <div className="@min-[560px]:hidden">
          <Chart
            view={view}
            lines={lines}
            points={points}
            played={played}
            selected={selected}
            onSelect={setSel}
            team={team}
            onPin={setPinned}
            onHover={setHoverTeam}
            teamColour={teamColour}
            compact
          />
        </div>
        <div className="hidden @min-[560px]:block">
          <Chart
            view={view}
            lines={lines}
            points={points}
            played={played}
            selected={selected}
            onSelect={setSel}
            team={team}
            onPin={setPinned}
            onHover={setHoverTeam}
            teamColour={teamColour}
          />
        </div>
      </div>

      <CardStrip
        cards={cards}
        selected={selected}
        onSelect={setSel}
        teamColour={teamColour}
      />

      {snapshot && snapshot.top.length > 0 && (
        <div className="mx-[14px] mb-[14px] flex flex-wrap items-center gap-3 rounded-[10px] border border-white/[0.05] bg-white/[0.02] px-3.5 py-3 @min-[560px]:mx-[18px] @min-[560px]:mb-[18px]">
          <span className="whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.15em] text-white/35">
            {selected > played
              ? "Top four going in"
              : `Top four after game ${snapshot.game_no}`}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {snapshot.top.map((t) => (
              <Link
                key={t.normalized_name}
                href={`/team/${t.normalized_name.replace(/ /g, "-")}`}
                className="flex items-center gap-[7px] rounded-[7px] px-2.5 py-1.5 transition-colors hover:brightness-125"
                style={{
                  background: t.is_focus ? `${teamColour}1f` : "rgba(0,0,0,0.25)",
                }}
              >
                <span className="font-mono text-[10.5px] font-extrabold text-white/40">
                  {ordinal(t.position)}
                </span>
                <span
                  className="whitespace-nowrap text-[11.5px] font-semibold"
                  style={{ color: t.is_focus ? teamColour : "rgba(255,255,255,0.75)" }}
                >
                  {t.name} · {t.points} pts
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({
  value,
  label,
  colour,
}: {
  value: string;
  label: string;
  colour?: string;
}) {
  return (
    <div className="flex flex-col items-end gap-[5px]">
      <span
        className="font-mono text-[18px] font-black leading-none"
        style={{ color: colour ?? "#fff" }}
      >
        {value}
      </span>
      <span className="whitespace-nowrap font-mono text-[8.5px] uppercase tracking-[0.1em] text-white/35">
        {label}
      </span>
    </div>
  );
}

/* ── Chart ────────────────────────────────────────────────────────────── */

/**
 * THE NARROW CHART HAS ITS OWN COORDINATE SPACE, and this is the whole point
 * of it.
 *
 * A 720-wide viewBox scaled into a 330px card is a factor of 0.46, so a 10px
 * label renders at four and a half pixels and the chart becomes decoration.
 * Drawing the narrow one at 360 wide puts it at roughly 1:1 against the card,
 * so the sizes below mean what they say on a phone. Crests, not names, for the
 * end labels at both sizes: club names clipped against the card edge, and
 * "Real" alone is two LaLiga clubs.
 */
const GEOM = {
  wide:   { w: 720, h: 300, padL: 38, padR: 34, crest: 16, gap: 19, focusW: 3.2, lineW: 1.5, litW: 2.4, label: 10, dot: 4, dotOn: 6.5 },
  narrow: { w: 360, h: 430, padL: 30, padR: 30, crest: 14, gap: 16, focusW: 2.6, lineW: 1.2, litW: 2,   label: 10, dot: 3.2, dotOn: 5.5 },
} as const;
const RESULT_COLOUR: Record<"W" | "D" | "L", string> = {
  W: "#4CAF50",
  D: "#FFC107",
  L: "#F44336",
};

function Chart({
  view,
  lines,
  points,
  played,
  selected,
  onSelect,
  team,
  onPin,
  onHover,
  teamColour,
  compact = false,
}: {
  view: ChartView;
  lines: Series[];
  points: TeamTrajectoryPoint[];
  played: number;
  selected: number;
  onSelect: (n: number) => void;
  team: string | null;
  onPin: (fn: (prev: string | null) => string | null) => void;
  onHover: (id: string | null) => void;
  teamColour: string;
  compact?: boolean;
}) {
  const dim = compact ? GEOM.narrow : GEOM.wide;
  const height = dim.h;
  const PAD_L = dim.padL;
  const PLOT_R = dim.w - dim.padR;
  const CREST = dim.crest;
  const LABEL_GAP = dim.gap;
  const top = 22;
  const bottom = height - 30;

  const race = view === "race";
  /* BOTH VIEWS STOP AT THE LAST GAME PLAYED.
     The pace view originally ran to game 38 so a dashed rate line had
     somewhere to go. In September that is thirty games of empty chart with
     every club squashed into the bottom sixth and their labels in a heap.
     Where the rate finishes is a single number, and it is already in the
     card header, so the chart draws only what has happened. */
  /* POSTPONEMENTS: the axis spans the MOST games any drawn club has played,
     not this club's count. A rival who has played a game in hand would
     otherwise run off the right-hand edge of the chart. A club with a game
     fewer simply has a shorter line, which is correct and is the honest way
     to compare under a postponement: points after N games, not points on a
     date when the clubs have played different numbers. */
  const lastX = Math.max(
    played,
    2,
    ...lines.map((s) => s.points[s.points.length - 1][0]),
  );
  const x = (game: number) =>
    PAD_L + ((game - 1) / Math.max(lastX - 1, 1)) * (PLOT_R - PAD_L);

  const extent = race ? positionExtent(lines) : pointsExtent(lines, null);
  const y = race
    ? (v: number) => top + ((v - 1) / Math.max(extent - 1, 1)) * (bottom - top)
    : (v: number) => bottom - (v / extent) * (bottom - top);

  const step = race ? 1 : Math.max(10, Math.ceil(extent / 5 / 10) * 10);
  const gridValues = race
    ? Array.from({ length: extent }, (_, i) => i + 1).filter(
        (p) => extent <= 10 || p === 1 || p % 2 === 0,
      )
    : Array.from({ length: Math.floor(extent / step) + 1 }, (_, i) => i * step);

  const path = (s: Series) =>
    s.points
      .map(([g, v], i) => `${i ? "L" : "M"}${x(g).toFixed(1)},${y(v).toFixed(1)}`)
      .join(" ");

  const focus = lines.find((s) => s.isFocus);
  const markerGame = Math.min(selected, played);

  /* Crests nudged apart so clubs level on points stay legible, each keeping a
     hairline back to where its line actually ends. */
  const endLabels = spread(
    LABEL_GAP,
    CREST,
    lines.map((s) => {
      const endGame = s.points[s.points.length - 1][0];
      return {
        id: s.id,
        name: s.name,
        badge: s.badge,
        isFocus: s.isFocus,
        lineX: x(endGame),
        lineY: y(s.last),
        x: x(endGame) + 9,
        y: y(s.last),
      };
    }),
    top,
    bottom,
  );

  return (
    <svg
      viewBox={`0 0 ${dim.w} ${height}`}
      className="block w-full"
      style={{ aspectRatio: `${dim.w} / ${height}` }}
      role="img"
      aria-label={
        race
          ? "League position after each game, this club against its nearest rivals"
          : "Points after each game"
      }
    >
      {gridValues.map((v) => (
        <g key={v}>
          <line
            x1={PAD_L}
            y1={y(v)}
            x2={PLOT_R}
            y2={y(v)}
            stroke="rgba(255,255,255,0.045)"
          />
          <text
            x={PAD_L - 7}
            y={y(v)}
            textAnchor="end"
            dominantBaseline="middle"
            className="fill-white/30 font-mono"
            fontSize={dim.label}
          >
            {race ? ordinal(v) : v}
          </text>
        </g>
      ))}

      {/* x labels: the club's own match count, never a matchday number */}
      {Array.from({ length: lastX }, (_, i) => i + 1)
        .filter(
          (gameNo) =>
            lastX <= 12 || gameNo === 1 || gameNo === lastX || gameNo % 5 === 0,
        )
        .map((gameNo) => (
          <text
            key={gameNo}
            x={x(gameNo)}
            y={height - 10}
            textAnchor="middle"
            className="font-mono"
            fontSize={dim.label}
            fill={gameNo === markerGame ? "#fff" : "rgba(255,255,255,0.35)"}
          >
            {gameNo}
          </text>
        ))}

      {/* Lines. The focus club is drawn last so it sits on top. */}
      {[...lines].sort((a, b) => Number(a.isFocus) - Number(b.isFocus)).map((s) => {
        const lit = team === s.id;
        const faded = team !== null && !lit && !s.isFocus;
        return (
          <g key={s.id}>
            <path
              d={path(s)}
              fill="none"
              stroke="rgba(0,0,0,0)"
              strokeWidth={14}
              style={{ cursor: "pointer" }}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") onHover(s.id);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse") onHover(null);
              }}
              onClick={() => onPin((p) => (p === s.id ? null : s.id))}
            />
            <path
              d={path(s)}
              fill="none"
              stroke={s.isFocus ? teamColour : lit ? "#fff" : "rgba(255,255,255,1)"}
              strokeWidth={s.isFocus ? dim.focusW : lit ? dim.litW : dim.lineW}
              strokeOpacity={s.isFocus ? 1 : lit ? 0.9 : faded ? 0.08 : 0.22}
              strokeLinejoin="round"
              strokeLinecap="round"
              className="pointer-events-none transition-[stroke-opacity] duration-300"
            />
          </g>
        );
      })}

      {/* Result dots on this club's line */}
      {focus &&
        points.map((p) => {
          const v = race ? p.position : p.points;
          return (
            <circle
              key={p.lens_match_id}
              cx={x(p.gameweek)}
              cy={y(v)}
              r={p.gameweek === markerGame ? dim.dotOn : dim.dot}
              fill={RESULT_COLOUR[p.result]}
              stroke="#121011"
              strokeWidth={2}
              className="pointer-events-none"
            />
          );
        })}

      {/* End labels: the crest and nothing else.
          Two LaLiga clubs shorten to "Real" and three to "Deportivo", so an
          abbreviation is ambiguous exactly where the chart is busiest, and
          the full names clipped against the card edge. The crest is never
          either. Tapping one follows that club's line; the table under the
          chart names them. */}
      {endLabels.map((l) => (
        <g
          key={l.id}
          opacity={team !== null && team !== l.id && !l.isFocus ? 0.3 : 1}
          style={{ cursor: "pointer" }}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") onHover(l.id);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") onHover(null);
          }}
          onClick={(e) => {
            e.stopPropagation();
            onPin((p) => (p === l.id ? null : l.id));
          }}
        >
          <title>{l.name}</title>
          {/* A finger is wider than a crest. This invisible square gives the
              label a target about twice the crest's size without changing
              how it looks. */}
          <rect
            x={l.x - CREST * 0.5}
            y={l.y - CREST}
            width={CREST * 2}
            height={CREST * 2}
            fill="rgba(0,0,0,0)"
          />
          {/* A hairline back to the line end, because a de-collided crest no
              longer sits exactly where its line finishes. */}
          <line
            x1={l.lineX}
            y1={l.lineY}
            x2={l.x - 3}
            y2={l.y}
            stroke={l.isFocus ? teamColour : "rgba(255,255,255,0.18)"}
            strokeWidth={1}
          />
          {l.badge ? (
            <image
              href={l.badge}
              x={l.x}
              y={l.y - CREST / 2}
              width={CREST}
              height={CREST}
              preserveAspectRatio="xMidYMid meet"
            />
          ) : (
            <circle
              cx={l.x + CREST / 2}
              cy={l.y}
              r={CREST / 2.6}
              fill={l.isFocus ? teamColour : "rgba(255,255,255,0.25)"}
            />
          )}
        </g>
      ))}

      {/* Selected game */}
      <line
        x1={x(markerGame)}
        y1={top - 8}
        x2={x(markerGame)}
        y2={bottom}
        stroke="rgba(255,255,255,0.2)"
        strokeDasharray="2 4"
        className="pointer-events-none"
      />

      {/* One tap target per game.
          CLAMPED TO THE PLOT, which is not a detail. These are drawn last, so
          they sit on top of everything; unclamped, the final column reached
          into the label gutter and swallowed every tap on a crest, which is
          why following a rival did nothing at all. They stop at the plot edge
          and the gutter belongs to the labels. */}
      {Array.from({ length: played }, (_, i) => i + 1).map((gameNo) => {
        const w = (PLOT_R - PAD_L) / Math.max(lastX - 1, 1);
        const left = Math.max(0, x(gameNo) - w / 2);
        const right = Math.min(PLOT_R, x(gameNo) + w / 2);
        if (right <= left) return null;
        return (
          <rect
            key={gameNo}
            x={left}
            y={0}
            width={right - left}
            height={height}
            fill="rgba(0,0,0,0)"
            style={{ cursor: "pointer" }}
            onClick={() => onSelect(gameNo)}
          >
            <title>{`Game ${gameNo}`}</title>
          </rect>
        );
      })}
    </svg>
  );
}

/**
 * Push overlapping end labels apart, keeping their order.
 *
 * Six clubs three points apart in September put six crests in the same 20
 * pixels. One pass down the sorted list enforcing a minimum gap, then one
 * pass back up so the run does not spill past the bottom of the plot. Each
 * label keeps a hairline back to where its line truly ends, so moving it
 * never claims the club is somewhere it is not.
 */
function spread<T extends { y: number }>(
  LABEL_GAP: number,
  CREST: number,
  labels: T[],
  top: number,
  bottom: number,
): T[] {
  const sorted = [...labels].sort((a, b) => a.y - b.y);

  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i].y - sorted[i - 1].y;
    if (gap < LABEL_GAP) sorted[i].y = sorted[i - 1].y + LABEL_GAP;
  }

  const overflow = sorted.length
    ? sorted[sorted.length - 1].y - (bottom + CREST / 2)
    : 0;
  if (overflow > 0) {
    for (const l of sorted) l.y -= overflow;
    for (let i = sorted.length - 2; i >= 0; i--) {
      const gap = sorted[i + 1].y - sorted[i].y;
      if (gap < LABEL_GAP) sorted[i].y = sorted[i + 1].y - LABEL_GAP;
    }
  }

  const ceiling = top - CREST / 2;
  if (sorted.length && sorted[0].y < ceiling) {
    const lift = ceiling - sorted[0].y;
    for (const l of sorted) l.y += lift;
  }

  return sorted;
}

/* ── The card strip ───────────────────────────────────────────────────── */

function CardStrip({
  cards,
  selected,
  onSelect,
  teamColour,
}: {
  cards: Card[];
  selected: number;
  onSelect: (n: number) => void;
  teamColour: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<number, HTMLDivElement>());

  // Keep the selected card in view when the chart is what moved the selection.
  useEffect(() => {
    const el = items.current.get(selected);
    if (!el || !scroller.current) return;
    const box = scroller.current.getBoundingClientRect();
    const card = el.getBoundingClientRect();
    if (card.left >= box.left && card.right <= box.right) return;
    scroller.current.scrollTo({
      left:
        scroller.current.scrollLeft +
        (card.left - box.left) -
        (box.width - card.width) / 2,
      behavior: "smooth",
    });
  }, [selected]);

  return (
    <div className="border-t border-white/[0.05]">
      <div
        ref={scroller}
        className="flex gap-2 overflow-x-auto overflow-y-hidden px-[14px] py-3.5 [scrollbar-width:none] @min-[560px]:px-[18px] [&::-webkit-scrollbar]:hidden"
      >
        {cards.map((c) => {
          const on = c.gameNo === selected;
          return (
            <div
              key={c.key}
              ref={(el) => {
                if (el) items.current.set(c.gameNo, el);
                else items.current.delete(c.gameNo);
              }}
              className="w-[128px] flex-none @min-[560px]:w-[142px]"
            >
              <button
                type="button"
                onClick={() => onSelect(c.gameNo)}
                aria-pressed={on}
                className={`flex w-full flex-col gap-2 overflow-hidden rounded-[10px] border px-3 pb-3 text-left transition-all ${
                  c.kind === "upcoming" ? "border-dashed" : "border-solid"
                } ${
                  on
                    ? "-translate-y-[2px] border-white/[0.22] bg-white/[0.06]"
                    : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.16]"
                }`}
              >
                <span
                  className="-mx-3 h-[3px]"
                  style={{
                    background:
                      c.kind === "played"
                        ? RESULT_COLOUR[c.result]
                        : "rgba(255,255,255,0.08)",
                  }}
                />

                <span className="flex items-center justify-between pt-0.5">
                  <span className="font-mono text-[9px] tracking-[0.1em] text-white/40">
                    Game {c.gameNo}
                  </span>
                  <span className="font-mono text-[9px] text-white/30">
                    {c.date.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </span>

                <span className="flex min-w-0 items-center gap-1.5">
                  {c.opponentBadge ? (
                    <Image
                      src={c.opponentBadge}
                      alt=""
                      width={16}
                      height={16}
                      className="h-4 w-4 shrink-0 object-contain"
                    />
                  ) : (
                    <span className="h-4 w-4 shrink-0 rounded-full bg-white/10" />
                  )}
                  <span className="truncate text-[12px] font-semibold text-white/85">
                    {c.opponent}
                  </span>
                </span>

                {c.kind === "played" ? (
                  <span className="font-mono text-[22px] font-black leading-none text-white">
                    {c.score}
                  </span>
                ) : (
                  <span className="font-mono text-[22px] font-black leading-none text-white/25">
                    {c.kickoff ?? "vs"}
                  </span>
                )}

                <span className="flex items-center gap-1.5 border-t border-white/[0.05] pt-2">
                  <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-white/30">
                    {c.kind === "played" ? (c.isHome ? "Home" : "Away") : "Upcoming"}
                  </span>
                  <span className="flex-1" />
                  {c.kind === "played" && (
                    <span
                      className="font-mono text-[11px] font-extrabold"
                      style={{ color: c.position === 1 ? teamColour : "#fff" }}
                    >
                      {ordinal(c.position)}
                      {c.moved === "up" ? " ▲" : c.moved === "down" ? " ▼" : ""}
                    </span>
                  )}
                </span>
              </button>

              {/* THE WAY TO THE MATCH PAGE, and it has to look like one.
                  This was a 9px grey caption under the card and nobody found
                  it. Tapping the card still selects it for the chart, so the
                  link is its own target: a bordered pill, lit in the club
                  colour once that card is the selected one. */}
              <Link
                href={c.href}
                style={
                  on
                    ? { borderColor: `${teamColour}66`, background: `${teamColour}1f` }
                    : undefined
                }
                className={`mt-1.5 flex items-center justify-center gap-1.5 rounded-[7px] border py-[7px] font-mono text-[9.5px] uppercase tracking-[0.12em] transition-colors ${
                  on
                    ? "text-white"
                    : "border-white/[0.08] bg-white/[0.03] text-white/55 hover:border-white/20 hover:text-white"
                }`}
              >
                {c.kind === "played" ? "Match story" : "Preview"}
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden>
                  <path
                    d="M6 4l4 4-4 4"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* Kept for the goal-difference chip, which reads better signed. */
export { signed };
