"use client";

import type { Shot } from "@/types/feed";
import type { MatchOption } from "./match-filter-strip";
import { VenueIcon } from "./venue-icon";

/** Brand coral — the switch is a control, not data, so it stays brand-coloured
 *  rather than taking the team accent the shot dots use. */
const SWITCH_ON = "#FF4F38";
import {
  classifyZone,
  resultLabel,
  SITUATION_LABELS,
  BODY_LABELS,
} from "@/lib/utils/shot-map";
import {
  ARC_R,
  GOAL_DEPTH,
  GOAL_W,
  GOAL_X,
  PA_D,
  PA_W,
  PA_X,
  PEN_SPOT,
  PITCH_W,
  SY_D,
  SY_W,
  SY_X,
  outcomeFill,
  outcomeOf,
  outcomeStroke,
  shotX,
  shotY,
} from "@/lib/utils/shot-map-view";
import type { ShotMapModel } from "./use-shot-map-model";

/**
 * The cropped upright pitch. Identical on both breakpoints — only the
 * surrounding chrome differs — so it lives here rather than in either card.
 *
 * `onPick` is wired to both hover and click by the callers: hover is the
 * desktop affordance (design 3a), tap is the mobile one (4a), and attaching
 * both costs nothing since a device only fires the one it has.
 */
export function ShotPitch({
  model,
  onPick,
}: {
  model: ShotMapModel;
  onPick: (s: Shot) => void;
}) {
  const { depth, accent, zoneRects, paintedDots, selected } = model;
  const marked = selected ? paintedDots.find((d) => d.s === selected) : undefined;

  return (
    <svg
      viewBox={pitchViewBox(depth)}
      className="w-full block rounded-[10px]"
      style={{ background: "#0a0a0a" }}
    >
      <PitchLines depth={depth} />

      {zoneRects?.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          fill={`${accent}17`}
          stroke={`${accent}66`}
          strokeWidth={1.5}
        />
      ))}

      {paintedDots.map((d) => (
        <circle
          key={d.i}
          cx={shotX(d.s.y)}
          cy={shotY(d.s.x)}
          r={d.r}
          fill={d.fill}
          stroke={d.stroke}
          strokeWidth={1.5}
          opacity={d.op}
          style={{ cursor: "pointer", transition: "opacity 250ms ease" }}
          onMouseEnter={() => onPick(d.s)}
          onClick={() => onPick(d.s)}
        />
      ))}

      {/* Dashed ring marking the shot the reader is describing, so the panel
          and the pitch are unambiguously about the same attempt. Drawn last
          and non-interactive so it never blocks a neighbouring dot. */}
      {marked && (
        <circle
          cx={shotX(marked.s.y)}
          cy={shotY(marked.s.x)}
          r={marked.r + 7}
          fill="none"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth={1.6}
          strokeDasharray="4 3"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}

/** viewBox for the cropped upright pitch: the net above y = 0, `depth` below. */
export function pitchViewBox(depth: number): string {
  return `0 ${-GOAL_DEPTH - 4} ${PITCH_W} ${depth + GOAL_DEPTH + 4}`;
}

/**
 * Markings of the cropped upright pitch — goal, goal line, touchlines, boxes,
 * spot and arc. Shared by the shot map and the goalkeeper save map so the two
 * pitches are drawn identically.
 */
export function PitchLines({ depth }: { depth: number }) {
  return (
    <>
      <rect
        x={GOAL_X}
        y={-GOAL_DEPTH}
        width={GOAL_W}
        height={GOAL_DEPTH}
        fill="none"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth={2.5}
      />
      <line x1={0} y1={0} x2={PITCH_W} y2={0} stroke="rgba(255,255,255,0.10)" strokeWidth={1.5} />
      <line x1={2} y1={0} x2={2} y2={depth} stroke="rgba(255,255,255,0.06)" />
      <line x1={PITCH_W - 2} y1={0} x2={PITCH_W - 2} y2={depth} stroke="rgba(255,255,255,0.06)" />
      <rect x={PA_X} y={0} width={PA_W} height={PA_D} fill="none" stroke="rgba(255,255,255,0.08)" />
      <rect x={SY_X} y={0} width={SY_W} height={SY_D} fill="none" stroke="rgba(255,255,255,0.08)" />
      <circle cx={PITCH_W / 2} cy={PEN_SPOT} r={2.5} fill="rgba(255,255,255,0.12)" />
      <path
        d={`M ${PITCH_W / 2 - ARC_R * 0.8} ${PA_D} A ${ARC_R} ${ARC_R} 0 0 0 ${PITCH_W / 2 + ARC_R * 0.8} ${PA_D}`}
        fill="none"
        stroke="rgba(255,255,255,0.08)"
      />
    </>
  );
}

/**
 * Docked shot reader. Sits in the right rail on desktop and directly under
 * the pitch on mobile — either way it never covers the shots, which is the
 * whole point of replacing the floating tooltip.
 */
export function ShotReader({
  shot,
  accent,
  emptyTitle,
  match,
  neutralVenue = false,
}: {
  shot: Shot | null;
  accent: string;
  emptyTitle: string;
  /** Fixture this shot came from, for the opponent crest. */
  match?: MatchOption | null;
  neutralVenue?: boolean;
}) {
  const base = "rounded-[10px] px-3.5 py-3 flex flex-col gap-2.5";

  if (!shot) {
    return (
      <div
        className={base}
        style={{
          minHeight: 118,
          border: "1px solid rgba(var(--fs-ink-rgb),0.05)",
          background: "rgba(var(--fs-ink-rgb),0.012)",
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{
              background: "rgba(var(--fs-ink-rgb),0.1)",
              border: "1.5px solid rgba(var(--fs-ink-rgb),0.2)",
            }}
          />
          <span className="text-[13px] font-extrabold" style={{ color: "rgba(var(--fs-ink-rgb),0.9)" }}>
            {emptyTitle}
          </span>
        </div>
        <span className="text-[12px]" style={{ color: "rgba(var(--fs-ink-rgb),0.4)" }}>
          Details appear here — nothing covers the pitch.
        </span>
      </div>
    );
  }

  const o = outcomeOf(shot);
  const rows: { k: string; v: string }[] = [
    { k: "xG", v: Number(shot.xg).toFixed(2) },
    { k: "Zone", v: classifyZone(shot.x, shot.y) },
    { k: "Situation", v: SITUATION_LABELS[shot.situation] ?? shot.situation },
    { k: "Body part", v: BODY_LABELS[shot.shot_type] ?? shot.shot_type },
  ];
  if (shot.last_action) rows.push({ k: "Assist", v: shot.last_action });

  return (
    <div
      className={base}
      style={{
        minHeight: 118,
        border: `1px solid ${o === "goal" ? `${accent}4d` : "rgba(var(--fs-ink-rgb),0.07)"}`,
        background: o === "goal" ? `${accent}0d` : "rgba(var(--fs-ink-rgb),0.015)",
      }}
    >
      <div className="flex items-center gap-2">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ background: outcomeFill(o, accent), border: `1.5px solid ${outcomeStroke(o)}` }}
        />
        <span className="text-[13px] font-extrabold" style={{ color: "rgba(var(--fs-ink-rgb),0.9)" }}>
          {o === "own" ? "Own goal" : resultLabel(shot.result)}
        </span>
        <div className="flex-1" />
        <span className="font-mono text-[11px] tabular-nums" style={{ color: "rgba(var(--fs-ink-rgb),0.35)" }}>
          {shot.minute}&apos;
        </span>
      </div>

      {/* Opponent crest + fixture. Falls back to the raw pairing when the
          badge lookup misses — a missing crest is never a missing fixture. */}
      <div className="flex items-center gap-1.5 min-w-0">
        {match?.badgeUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={match.badgeUrl}
            alt=""
            width={16}
            height={16}
            crossOrigin="anonymous"
            className="object-contain shrink-0"
          />
        )}
        <span className="text-[12px] truncate" style={{ color: "rgba(var(--fs-ink-rgb),0.4)" }}>
          {match
            ? `${match.opponent}${neutralVenue ? "" : ` (${match.venue})`} · ${match.dateLabel}`
            : `${shot.home_team} v ${shot.away_team}`}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-[7px] pt-0.5">
        {rows.map((r) => (
          <div key={r.k} className="flex items-baseline justify-between gap-2">
            <span
              className="font-mono text-[10px] uppercase tracking-[0.1em]"
              style={{ color: "rgba(var(--fs-ink-rgb),0.28)" }}
            >
              {r.k}
            </span>
            <span
              className="text-[12px] font-semibold text-right truncate"
              style={{ color: "rgba(var(--fs-ink-rgb),0.8)" }}
            >
              {r.v}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── Shot-zone rows (rail on desktop, bottom section on mobile) ─── */
export function ZoneRows({ model }: { model: ShotMapModel }) {
  const { zoneRows, activeZone, pinnedZone, setPinnedZone, setHoverZone, accent } = model;

  return (
    <>
      {zoneRows.map((z) => {
        const on = activeZone === z.zone;
        return (
          <button
            key={z.zone}
            type="button"
            className="grid items-center gap-2.5 px-2 py-1.5 rounded-lg cursor-pointer text-left w-full"
            style={{
              gridTemplateColumns: "1fr 62px 46px",
              background: on ? "rgba(var(--fs-ink-rgb),0.04)" : "transparent",
              transition: "background 250ms ease",
            }}
            onMouseEnter={() => setHoverZone(z.zone)}
            onMouseLeave={() => setHoverZone(null)}
            onClick={() => setPinnedZone(pinnedZone === z.zone ? null : z.zone)}
          >
            <span
              className="text-[12px] font-semibold truncate"
              style={{ color: on ? "rgba(var(--fs-ink-rgb),0.95)" : "rgba(var(--fs-ink-rgb),0.62)" }}
            >
              {z.zone}
            </span>
            <div className="h-1 rounded-full overflow-hidden" style={{ background: "rgba(var(--fs-ink-rgb),0.055)" }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${z.width}%`,
                  background: on ? accent : `${accent}73`,
                  transition: "width 500ms ease",
                }}
              />
            </div>
            <span
              className="font-mono text-[11px] text-right tabular-nums"
              style={{ color: "rgba(var(--fs-ink-rgb),0.5)" }}
            >
              <span style={{ color: z.goals > 0 ? "#4CAF50" : "rgba(var(--fs-ink-rgb),0.28)" }}>{z.goals}</span>
              /{z.shots}
            </span>
          </button>
        );
      })}
    </>
  );
}

/* ─── Season <select> — native, so the popup is the OS list ─── */
export function SeasonSelect({
  model,
  id,
}: {
  /** Only the season fields — the save map passes its own model here. */
  model: Pick<ShotMapModel, "season" | "seasons" | "setSeason" | "setMatchSel" | "clearSelection">;
  id: string;
}) {
  const { season, seasons, setSeason, setMatchSel, clearSelection } = model;
  if (seasons.length <= 1) return null;

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <label
        htmlFor={id}
        className="font-mono text-[10px] font-bold uppercase tracking-[0.16em]"
        style={{ color: "rgba(var(--fs-ink-rgb),0.25)" }}
      >
        Season
      </label>
      {/* `.native-select` carries literal per-theme colours from globals.css —
          see the note there for why custom properties don't survive into the
          OS-drawn option list. */}
      <select
        id={id}
        value={season === "all" ? "all" : String(season)}
        onChange={(e) => {
          const v = e.target.value;
          setSeason(v === "all" ? "all" : Number(v));
          setMatchSel("all");
          clearSelection();
        }}
        className="native-select font-mono text-[12px] font-bold tracking-[0.05em] rounded-[9px] px-2.5 py-1.5 cursor-pointer"
        style={{ border: "1px solid rgba(var(--fs-ink-rgb),0.12)" }}
      >
        <option value="all">All seasons</option>
        {seasons.map((y) => (
          <option key={y} value={y}>
            {`${y}/${String(y + 1).slice(2)}`}
          </option>
        ))}
      </select>
    </div>
  );
}

/* ─── Outcome legend — tappable toggles on both breakpoints ─── */
export function OutcomeLegend({ model, chip }: { model: ShotMapModel; chip: boolean }) {
  const { legend, pinnedOutcome, setPinnedOutcome } = model;

  return (
    <>
      {legend.map((l) => {
        const on = pinnedOutcome === l.key;
        return (
          <button
            key={l.key}
            type="button"
            onClick={() => setPinnedOutcome(on ? null : l.key)}
            className={`flex items-center gap-1.5 cursor-pointer rounded-full ${chip ? "px-2 py-1.5" : ""}`}
            style={{
              background: on && chip ? "rgba(var(--fs-ink-rgb),0.08)" : "transparent",
              border: chip ? `1px solid ${on ? "rgba(var(--fs-ink-rgb),0.16)" : "transparent"}` : "none",
              transition: "all 200ms ease",
            }}
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: l.fill, border: `1.5px solid ${l.stroke}` }}
            />
            {/* Baseline-aligned pair; the dot stays centred on the row. */}
            <span className="flex items-baseline gap-1.5">
              <span
                className="font-mono text-[12px] uppercase tracking-[0.08em]"
                style={{ color: on ? "rgba(var(--fs-ink-rgb),0.8)" : "rgba(var(--fs-ink-rgb),0.4)" }}
              >
                {l.label}
              </span>
              <span
                className="font-mono font-extrabold text-[10px] tabular-nums"
                style={{ color: "rgba(var(--fs-ink-rgb),0.55)" }}
              >
                {l.n}
              </span>
            </span>
          </button>
        );
      })}
    </>
  );
}

/* ─── Filter pills ─── */
export function FilterPills({ model }: { model: ShotMapModel }) {
  const { filter, setFilter, clearSelection, accent } = model;

  return (
    <>
      {(["ALL", "GOALS", "ON TARGET", "BIG CHANCES"] as const).map((f) => {
        const on = filter === f;
        return (
          <button
            key={f}
            type="button"
            onClick={() => {
              setFilter(f);
              clearSelection();
            }}
            className="shrink-0 font-mono text-[12px] font-bold uppercase tracking-[0.12em] px-3 py-1.5 rounded-full cursor-pointer whitespace-nowrap"
            style={{
              color: on ? "rgba(var(--fs-ink-rgb),0.95)" : "rgba(var(--fs-ink-rgb),0.35)",
              background: on ? "rgba(var(--fs-ink-rgb),0.1)" : "transparent",
              border: `1px solid ${on ? accent : "rgba(var(--fs-ink-rgb),0.06)"}`,
              boxShadow: on ? `0 0 20px ${accent}22` : "none",
              transition: "all 300ms ease",
            }}
          >
            {f}
          </button>
        );
      })}
    </>
  );
}

/* ─── Match chips ─── */
export function MatchChips({
  model,
}: {
  model: Pick<
    ShotMapModel,
    "matchOptions" | "matchSel" | "setMatchSel" | "clearSelection" | "neutralVenue" | "accent"
  >;
}) {
  const { matchOptions, matchSel, setMatchSel, clearSelection, neutralVenue, accent } = model;

  return (
    <>
      {matchOptions.map((m) => {
        const on = matchSel === m.key;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => {
              setMatchSel(on ? "all" : m.key);
              clearSelection();
            }}
            className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full cursor-pointer"
            style={{
              background: on ? "rgba(var(--fs-ink-rgb),0.08)" : "rgba(var(--fs-ink-rgb),0.02)",
              border: `1px solid ${on ? accent : "rgba(var(--fs-ink-rgb),0.05)"}`,
              transition: "all 250ms ease",
            }}
          >
            {/* Crest 20×20, venue icon 16×16 — house sizes for filter chips
                (frontend/AGENTS.md). */}
            {m.badgeUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={m.badgeUrl}
                alt=""
                width={20}
                height={20}
                crossOrigin="anonymous"
                className="w-5 h-5 object-contain shrink-0"
              />
            ) : (
              <span
                className="w-5 h-5 rounded-full shrink-0"
                style={{ background: "rgba(var(--fs-ink-rgb),0.1)" }}
              />
            )}
            <span
              className="text-[12px] font-semibold whitespace-nowrap"
              style={{ color: on ? "rgba(var(--fs-ink-rgb),0.95)" : "rgba(var(--fs-ink-rgb),0.6)" }}
            >
              {m.opponentShort}
            </span>
            {/* Neutral fixtures (World Cup) have no home side to mark. */}
            {!neutralVenue && <VenueIcon venue={m.venue} on={on} size={16} />}
            <span
              className="font-mono text-[10px] whitespace-nowrap"
              style={{ color: on ? accent : "rgba(var(--fs-ink-rgb),0.3)" }}
            >
              {m.dateLabel}
            </span>
          </button>
        );
      })}
    </>
  );
}

/* ─── Clear-match pill ─── */
export function ClearMatch({
  model,
}: {
  model: Pick<ShotMapModel, "accent" | "setMatchSel" | "clearSelection">;
}) {
  const { accent, setMatchSel, clearSelection } = model;

  return (
    <button
      type="button"
      onClick={() => {
        setMatchSel("all");
        clearSelection();
      }}
      className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full cursor-pointer"
      style={{ background: `${accent}1a`, border: `1px solid ${accent}4d` }}
    >
      <span className="text-[12px] font-semibold whitespace-nowrap" style={{ color: "rgba(var(--fs-ink-rgb),0.95)" }}>
        Clear
      </span>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round">
        <path d="M18 6 6 18M6 6l12 12" />
      </svg>
    </button>
  );
}

/**
 * Dot-size key doubling as its own control: the sample dots show what the
 * encoding currently is, and the switch turns it off. When uniform, the
 * samples flatten to equal circles so the legend never claims a scale the
 * map isn't using.
 */
export function XgSizeKey({
  model,
  labelClassName = "",
}: {
  /** Only the size toggle — the match shot map passes its own state here. */
  model: Pick<ShotMapModel, "uniformSize" | "setUniformSize">;
  /** Extra classes for the text label, e.g. to make it screen-reader-only
   *  where the key has to share a narrow row. */
  labelClassName?: string;
}) {
  const { uniformSize, setUniformSize } = model;
  const samples = uniformSize ? [10, 10, 10] : [6, 10, 15];

  return (
    <div className="flex items-center gap-2">
      <span
        className={`font-mono text-[10px] uppercase tracking-[0.12em] whitespace-nowrap ${labelClassName}`}
        style={{ color: "rgba(var(--fs-ink-rgb),0.25)" }}
      >
        {uniformSize ? "Uniform dots" : "Dot size = xG"}
      </span>

      <span className="flex items-center gap-[5px]">
        {samples.map((d, i) => (
          <span
            key={i}
            className="rounded-full shrink-0"
            style={{
              width: d,
              height: d,
              background: "rgba(var(--fs-ink-rgb),0.3)",
              transition: "width 200ms ease, height 200ms ease",
            }}
          />
        ))}
      </span>

      <button
        type="button"
        role="switch"
        aria-checked={uniformSize}
        aria-label="Uniform dot size"
        onClick={() => setUniformSize(!uniformSize)}
        className="relative shrink-0 rounded-full cursor-pointer"
        style={{
          width: 30,
          height: 17,
          background: uniformSize ? SWITCH_ON : "rgba(var(--fs-ink-rgb),0.14)",
          border: `1px solid ${uniformSize ? SWITCH_ON : "rgba(var(--fs-ink-rgb),0.16)"}`,
          transition: "background 220ms ease, border-color 220ms ease",
        }}
      >
        <span
          className="absolute rounded-full"
          style={{
            width: 11,
            height: 11,
            top: 2,
            left: uniformSize ? 15 : 2,
            background: uniformSize ? "#fff" : "rgba(var(--fs-ink-rgb),0.55)",
            transition: "left 220ms ease, background 220ms ease",
          }}
        />
      </button>
    </div>
  );
}
