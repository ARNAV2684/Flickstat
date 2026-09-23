"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { MatchShot, MatchKeyEvent, MatchMomentumEvent } from "@/types/match";
import { buildMomentumBuckets, BUCKET } from "@/lib/utils/momentum-buckets";
import { displayTeamName } from "@/lib/utils/team-name";

/**
 * Match Momentum, territory tide.
 *
 * The pitch is split by a living boundary: the side holding the ball in the
 * other team's half owns more of the surface, and the line breathes toward
 * whoever is on top. A goal floods the whole pitch in the scoring side's
 * colour for a beat, then the tide returns to the run of play.
 *
 * Same weighted 5-minute buckets as the old bar chart
 * (lib/utils/momentum-buckets.ts), so the story it tells is unchanged. Club
 * matches only; the World Cup pages keep the bar chart.
 */

/* ── Pitch canvas (viewBox units) ── */
const W = 1050;
const H = 680;
/** Seconds to replay the whole match at 1x */
const REPLAY_SECONDS = 15;
/** How long a goal owns the pitch, in ms */
const FLOOD_MS = 1600;
/** Widest the tide pushes from the halfway line, as a share of pitch width */
const TIDE_REACH = 0.3;

/* ── River canvas ── */
const RW = 1000;
const RH = 190;
const R_AXIS = 95;
const R_AMP = 66;
const R_LEFT = 20;
const R_SPAN = 960;

interface Goal {
  minute: number;
  second: number;
  side: "home" | "away";
  who: string;
  ownGoal: boolean;
}

interface Props {
  shots: MatchShot[];
  keyEvents: MatchKeyEvent[];
  momentumEvents: MatchMomentumEvent[];
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
}

/**
 * Perceived lightness of a hex colour, so pitch lines stay readable on it.
 * The cut sits at 0.45 rather than the usual 0.6: a mid-grey kit (Real
 * Madrid resolves to #949494) reads far better with dark lines than white.
 */
function isLight(hex: string): boolean {
  const c = hex.replace("#", "");
  if (c.length < 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.45;
}

/** Catmull-Rom through points, emitted as a cubic bezier path. */
function crPath(pts: readonly (readonly [number, number])[]): string {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    d +=
      `C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6}` +
      ` ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6}` +
      ` ${p2[0]},${p2[1]}`;
  }
  return d;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function MatchMomentumTide({
  shots,
  keyEvents,
  momentumEvents,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
}: Props) {
  const uid = useId().replace(/[:]/g, "");
  const homeName = displayTeamName(homeTeam);
  const awayName = displayTeamName(awayTeam);

  const buckets = useMemo(
    () => buildMomentumBuckets(shots, keyEvents, momentumEvents),
    [shots, keyEvents, momentumEvents],
  );
  /** Last minute on the clock, stoppage time included */
  const endMin = buckets.length * BUCKET;

  const goals = useMemo<Goal[]>(
    () =>
      keyEvents
        .filter((e) => e.event_type === "Goal")
        .map((e) => ({
          minute: e.minute,
          second: e.second,
          side: e.side,
          who: e.player_name,
          ownGoal: e.is_own_goal,
        }))
        .sort((a, b) => a.minute - b.minute || a.second - b.second),
    [keyEvents],
  );

  /* ── Momentum curve, -1 (away on top) to 1 (home on top) ── */
  const vals = useMemo(() => {
    const diff = buckets.map((b) => b.home - b.away);
    const maxD = Math.max(1, ...diff.map(Math.abs));
    return diff.map((d) => d / maxD);
  }, [buckets]);

  const mAt = useCallback(
    (t: number) => {
      const f = Math.min(t, endMin) / BUCKET;
      const i = Math.floor(f);
      const u = f - i;
      const p = (k: number) => vals[clamp(k, 0, vals.length - 1)];
      const p0 = p(i - 1);
      const p1 = p(i);
      const p2 = p(i + 1);
      const p3 = p(i + 2);
      return (
        0.5 *
        (2 * p1 +
          (-p0 + p2) * u +
          (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u +
          (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)
      );
    },
    [vals, endMin],
  );

  /* ── River geometry (static) ── */
  const rx = useCallback(
    (t: number) => R_LEFT + (Math.min(t, endMin) / endMin) * R_SPAN,
    [endMin],
  );

  const river = useMemo(() => {
    const maxV = Math.max(1, ...buckets.flatMap((b) => [b.home, b.away]));
    const pts = (side: "home" | "away") =>
      buckets.map(
        (b, i) =>
          [
            R_LEFT + ((i * BUCKET) / endMin) * R_SPAN,
            R_AXIS + (side === "home" ? -1 : 1) * ((side === "home" ? b.home : b.away) / maxV) * R_AMP,
          ] as const,
      );
    const area = (pts: readonly (readonly [number, number])[]) =>
      `${crPath(pts)}L${pts[pts.length - 1][0]},${R_AXIS}L${pts[0][0]},${R_AXIS}Z`;
    const hp = pts("home");
    const ap = pts("away");
    return { homeArea: area(hp), awayArea: area(ap), homeLine: crPath(hp), awayLine: crPath(ap) };
  }, [buckets, endMin]);

  /* ── Summary chips ── */
  const summary = useMemo(() => {
    const sh = buckets.reduce((s, b) => s + b.home, 0);
    const sa = buckets.reduce((s, b) => s + b.away, 0);
    const total = sh + sa;
    const homeShare = total > 0 ? Math.round((sh / total) * 100) : 50;

    /* Longest unbroken run of buckets one side won */
    interface Spell {
      side: "home" | "away";
      start: number;
      len: number;
    }
    let best: Spell | null = null;
    let cur: Spell | null = null;
    buckets.forEach((b, i) => {
      const side: "home" | "away" | null = b.home > b.away ? "home" : b.away > b.home ? "away" : null;
      if (side !== null && cur !== null && cur.side === side) cur.len += 1;
      else cur = side !== null ? { side, start: i, len: 1 } : null;
      if (cur !== null && (best === null || cur.len > best.len)) best = { ...cur };
    });

    /* Single widest gap between the two */
    let peakGap = -1;
    let peakIdx = 0;
    let peakSide: "home" | "away" = "home";
    buckets.forEach((b, i) => {
      const gap = Math.abs(b.home - b.away);
      if (gap > peakGap) {
        peakGap = gap;
        peakIdx = i;
        peakSide = b.home >= b.away ? "home" : "away";
      }
    });

    return {
      homeShare,
      awayShare: 100 - homeShare,
      best: best as Spell | null,
      peak: { i: peakIdx, side: peakSide },
    };
  }, [buckets]);

  const teamOf = (side: "home" | "away") => ({
    name: side === "home" ? homeName : awayName,
    colour: side === "home" ? homeColour : awayColour,
    badge: side === "home" ? homeBadge : awayBadge,
  });

  /* ── Playback state ── */
  const prefersReduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [tilted, setTilted] = useState(true);
  const [toast, setToast] = useState<Goal | null>(null);

  const playingRef = useRef(false);
  const speedRef = useRef(1);
  const tRef = useRef(0);
  const frontRef = useRef(0);
  const firedRef = useRef<Set<number>>(new Set());
  const floodRef = useRef<{ side: "home" | "away"; start: number } | null>(null);
  const visibleRef = useRef(true);
  const startedRef = useRef(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ── Element refs the frame loop writes to directly ── */
  const rootRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<HTMLDivElement>(null);
  const gHomeRef = useRef<HTMLSpanElement>(null);
  const gAwayRef = useRef<HTMLSpanElement>(null);
  const homeFillRef = useRef<SVGPathElement>(null);
  const homeShadeRef = useRef<SVGPathElement>(null);
  const homeClipRef = useRef<SVGPathElement>(null);
  const awayClipRef = useRef<SVGPathElement>(null);
  const frontLineRef = useRef<SVGPathElement>(null);
  const frontGlowRef = useRef<SVGPathElement>(null);
  const pressGlowRef = useRef<SVGEllipseElement>(null);
  const flashRef = useRef<SVGRectElement>(null);
  const ripple1Ref = useRef<SVGCircleElement>(null);
  const ripple2Ref = useRef<SVGCircleElement>(null);
  const pastRectRef = useRef<SVGRectElement>(null);
  const headRef = useRef<SVGLineElement>(null);
  const headDotRef = useRef<SVGCircleElement>(null);
  const riverWrapRef = useRef<HTMLDivElement>(null);

  const setPlay = useCallback((on: boolean) => {
    playingRef.current = on;
    setPlaying(on);
  }, []);

  const fireGoal = useCallback((g: Goal) => {
    setToast(g);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
    floodRef.current = { side: g.side, start: performance.now() };
    const el = g.side === "home" ? gHomeRef.current : gAwayRef.current;
    if (el) {
      el.classList.remove("mmt-bump");
      void el.offsetWidth;
      el.classList.add("mmt-bump");
    }
  }, []);

  /* ── The frame loop ── */
  useEffect(() => {
    let raf = 0;
    let last: number | null = null;

    const draw = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const reduced = prefersReduced;

      if (playingRef.current) {
        tRef.current += (dt * endMin * speedRef.current) / REPLAY_SECONDS;
        if (tRef.current >= endMin) {
          tRef.current = endMin;
          playingRef.current = false;
          setPlaying(false);
        }
      }
      const t = tRef.current;

      goals.forEach((g, i) => {
        if (t >= g.minute && !firedRef.current.has(i)) {
          firedRef.current.add(i);
          if (playingRef.current && !reduced) fireGoal(g);
        }
      });

      /* Score */
      if (gHomeRef.current)
        gHomeRef.current.textContent = String(
          goals.filter((g) => g.side === "home" && g.minute <= t).length,
        );
      if (gAwayRef.current)
        gAwayRef.current.textContent = String(
          goals.filter((g) => g.side === "away" && g.minute <= t).length,
        );

      /* Tide: ease the boundary toward the momentum reading */
      const target = mAt(t);
      frontRef.current +=
        (target - frontRef.current) *
        (reduced ? 1 : Math.min(1, dt * 6 + (playingRef.current ? 0 : 0.25)));
      const front = frontRef.current;

      /* A goal pushes the boundary clean off the pitch, then it eases back */
      let flood = 0;
      const fl = floodRef.current;
      if (fl) {
        const p = (now - fl.start) / FLOOD_MS;
        if (p >= 1) floodRef.current = null;
        else flood = p < 0.16 ? p / 0.16 : Math.pow(1 - (p - 0.16) / 0.84, 1.7);
      }
      const floodDir = fl ? (fl.side === "home" ? 1 : -1) : 0;

      const tideBase = W / 2 + front * W * TIDE_REACH;
      const floodBase = floodDir >= 0 ? W + 70 : -70;
      const base = tideBase + (floodBase - tideBase) * flood;

      const amp = W * 0.03 * (0.35 + Math.abs(front)) * (1 - flood);
      const wt = reduced ? 0 : now / 1000;
      const lo = Math.min(60, base);
      const hi = Math.max(W - 60, base);
      const pts: [number, number][] = [];
      for (let k = 0; k <= 6; k++) {
        const y = (k / 6) * H;
        const x =
          base + amp * Math.sin(wt * 1.4 + k * 1.25) + front * W * 0.04 * Math.sin(k * 0.9 + t * 0.2);
        pts.push([clamp(x, lo, hi), y]);
      }
      pts[0][1] = -10;
      pts[6][1] = H + 10;

      const line = crPath(pts);
      const curve = line.replace(/^M[^C]+/, "");
      const homeD = `M-10,-10L${pts[0][0]},${pts[0][1]}${curve}L-10,${H + 10}Z`;
      const awayD = `M${W + 10},-10L${pts[0][0]},${pts[0][1]}${curve}L${W + 10},${H + 10}Z`;

      homeFillRef.current?.setAttribute("d", homeD);
      homeShadeRef.current?.setAttribute("d", homeD);
      homeClipRef.current?.setAttribute("d", homeD);
      awayClipRef.current?.setAttribute("d", awayD);
      frontLineRef.current?.setAttribute("d", line);
      frontGlowRef.current?.setAttribute("d", line);
      frontLineRef.current?.setAttribute("stroke-opacity", String(0.9 * (1 - flood)));
      frontGlowRef.current?.setAttribute("stroke-opacity", String(0.12 * (1 - flood)));

      /* Glow over the goal being attacked */
      if (pressGlowRef.current) {
        pressGlowRef.current.setAttribute("cx", front >= 0 ? String(W - 120) : "120");
        pressGlowRef.current.setAttribute("opacity", (Math.abs(front) * 0.9 * (1 - flood)).toFixed(3));
      }

      /* Goal: white flash plus two rings from the goal line */
      flashRef.current?.setAttribute("opacity", (flood * 0.22).toFixed(3));
      if (fl) {
        const p = (now - fl.start) / FLOOD_MS;
        const cx = fl.side === "home" ? W - 14 : 14;
        (
          [
            [ripple1Ref.current, 0],
            [ripple2Ref.current, 0.18],
          ] as const
        ).forEach(([c, delay]) => {
          if (!c) return;
          const q = clamp(p - delay, 0, 1);
          c.setAttribute("cx", String(cx));
          c.setAttribute("r", String(q * 340));
          c.setAttribute("opacity", ((1 - q) * 0.85).toFixed(3));
        });
      } else {
        ripple1Ref.current?.setAttribute("opacity", "0");
        ripple2Ref.current?.setAttribute("opacity", "0");
      }

      /* Clock and river head */
      const mm = Math.min(90, Math.floor(t));
      if (clockRef.current) clockRef.current.textContent = t > 90 ? "90+" : `${mm}'`;
      if (phaseRef.current)
        phaseRef.current.textContent =
          t <= 0.01 ? "Kick off" : t < 45 ? "1st half" : t < 90 ? "2nd half" : "Full time";

      const x = rx(t);
      pastRectRef.current?.setAttribute("width", String(x));
      headRef.current?.setAttribute("x1", String(x));
      headRef.current?.setAttribute("x2", String(x));
      headDotRef.current?.setAttribute("cx", String(x));
      headDotRef.current?.setAttribute("cy", String(R_AXIS - front * R_AMP * 0.8));
      headDotRef.current?.setAttribute("fill", front >= 0 ? homeColour : awayColour);
    };

    if (prefersReduced) {
      /* No playback: paint the finished match once and leave it there */
      tRef.current = endMin;
      frontRef.current = mAt(endMin);
      goals.forEach((_, i) => firedRef.current.add(i));
      draw(performance.now());
      return;
    }

    const frame = (now: number) => {
      if (visibleRef.current) draw(now);
      else last = now;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [endMin, goals, mAt, rx, fireGoal, homeColour, awayColour, prefersReduced]);

  /* Play from the first whistle the first time the card is on screen */
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => {
        visibleRef.current = entry.isIntersecting;
        if (entry.isIntersecting && !startedRef.current && !prefersReduced) {
          startedRef.current = true;
          tRef.current = 0;
          frontRef.current = 0;
          firedRef.current.clear();
          setPlay(true);
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [prefersReduced, setPlay]);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  /* ── Controls ── */
  const replay = useCallback(() => {
    tRef.current = 0;
    frontRef.current = 0;
    firedRef.current.clear();
    floodRef.current = null;
    setToast(null);
    setPlay(true);
  }, [setPlay]);

  const togglePlay = useCallback(() => {
    if (tRef.current >= endMin) {
      replay();
      return;
    }
    setPlay(!playingRef.current);
  }, [endMin, replay, setPlay]);

  const cycleSpeed = useCallback(() => {
    const next = speedRef.current === 1 ? 2 : speedRef.current === 2 ? 0.5 : 1;
    speedRef.current = next;
    setSpeed(next);
  }, []);

  /* ── Scrub the timeline ── */
  const seek = useCallback(
    (clientX: number) => {
      const wrap = riverWrapRef.current;
      if (!wrap) return;
      const r = wrap.getBoundingClientRect();
      const xv = ((clientX - r.left) / r.width) * RW;
      const t = clamp(((xv - R_LEFT) / R_SPAN) * endMin, 0, endMin);
      tRef.current = t;
      firedRef.current = new Set(
        goals.flatMap((g, i) => (g.minute <= t ? [i] : [])),
      );
      floodRef.current = null;
      setToast(null);
    },
    [endMin, goals],
  );

  const dragging = useRef(false);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setPlay(false);
    seek(e.clientX);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging.current) seek(e.clientX);
  };
  const endDrag = () => {
    dragging.current = false;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.code === "Space") {
      e.preventDefault();
      togglePlay();
    } else if (e.code === "ArrowRight") {
      e.preventDefault();
      tRef.current = clamp(tRef.current + 2, 0, endMin);
    } else if (e.code === "ArrowLeft") {
      e.preventDefault();
      tRef.current = clamp(tRef.current - 2, 0, endMin);
      firedRef.current = new Set(
        goals.flatMap((g, i) => (g.minute <= tRef.current ? [i] : [])),
      );
    }
  };

  /* ── Static bits ── */
  const homeLines = isLight(homeColour) ? "rgba(20,18,19,.45)" : "rgba(255,255,255,.55)";
  const awayLines = isLight(awayColour) ? "rgba(20,18,19,.45)" : "rgba(255,255,255,.55)";
  /* Drop any tick that would sit on top of the FT label at the right end */
  const ticks = [0, 15, 30, 45, 60, 75, 90].filter((t) => t <= endMin && endMin - t !== 5);

  const best = summary.best;
  const chips = [
    { v: `${summary.homeShare}%`, l: `${homeName} pressure share`, c: homeColour },
    { v: `${summary.awayShare}%`, l: `${awayName} pressure share`, c: awayColour },
    ...(best
      ? [
          {
            v: `${best.start * BUCKET}' to ${(best.start + best.len) * BUCKET}'`,
            l: `Longest spell, ${teamOf(best.side).name}`,
            c: teamOf(best.side).colour,
          },
        ]
      : []),
    {
      v: `${summary.peak.i * BUCKET}'`,
      l: `Peak surge, ${teamOf(summary.peak.side).name}`,
      c: teamOf(summary.peak.side).colour,
    },
  ];

  const crest = (badge: string | null, name: string, colour: string, size: number) =>
    badge ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={badge}
        alt=""
        width={size}
        height={size}
        className="object-contain"
        style={{ width: size, height: size }}
      />
    ) : (
      <span
        className="grid place-items-center rounded-full font-extrabold"
        style={{
          width: size,
          height: size,
          background: colour,
          color: isLight(colour) ? "#17151A" : "#fff",
          fontSize: size * 0.38,
        }}
      >
        {name.charAt(0)}
      </span>
    );

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label={`Match momentum. ${homeName} ${summary.homeShare} percent of attacking pressure, ${awayName} ${summary.awayShare} percent.`}
      className="relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-4 outline-none focus-visible:border-text-primary/20"
    >
      <style>{`
        @keyframes mmt-bump { 0% { transform: scale(1.55); } 100% { transform: scale(1); } }
        .mmt-bump { animation: mmt-bump .6s cubic-bezier(.2,.9,.3,1.3); }
        .mmt-tilt { transition: transform .8s cubic-bezier(.4,0,.2,1); transform-origin: 50% 60%; }
        .mmt-tilt.on { transform: rotateX(32deg) scale(.94); }
        .mmt-toast { transition: opacity .35s, transform .35s cubic-bezier(.2,.9,.3,1.2); }
        @media (max-width: 560px) { .mmt-tilt.on { transform: rotateX(24deg) scale(.96); } }
        @media (prefers-reduced-motion: reduce) {
          .mmt-tilt, .mmt-toast { transition: none; }
          .mmt-bump { animation: none; }
        }
      `}</style>

      {/* Glass sheen */}
      <div className="pointer-events-none absolute left-0 right-1/2 top-0 bottom-1/2 rounded-tl-[var(--radius-card)] bg-gradient-to-br from-text-primary/[0.012] to-transparent" />

      {/* Header */}
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
            Match Momentum
          </p>
          <p className="mt-1 font-mono text-[9.5px] font-bold uppercase tracking-[1.6px] text-text-primary/25">
            Territory tide
          </p>
        </div>
        <div className="text-right font-mono">
          <div
            ref={clockRef}
            className="text-[26px] font-black leading-none tabular-nums text-text-primary sm:text-[34px]"
          >
            0&apos;
          </div>
          <div
            ref={phaseRef}
            className="mt-1 text-[9px] font-bold uppercase tracking-[2px] text-text-primary/35"
          >
            Kick off
          </div>
        </div>
      </div>

      {/* Scoreline */}
      <div className="relative mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-5">
        <div className="flex min-w-0 items-center gap-2">
          {crest(homeBadge, homeName, homeColour, 32)}
          <span className="line-clamp-2 text-[13px] font-extrabold leading-tight text-text-primary/90 sm:text-[17px]">
            {homeName}
          </span>
        </div>
        <div className="flex items-baseline gap-2 font-mono text-[30px] font-black leading-none tabular-nums text-text-primary sm:text-[42px]">
          <span ref={gHomeRef} className="inline-block">
            0
          </span>
          <span className="text-text-primary/30">:</span>
          <span ref={gAwayRef} className="inline-block">
            0
          </span>
        </div>
        <div className="flex min-w-0 items-center justify-end gap-2">
          <span className="line-clamp-2 text-right text-[13px] font-extrabold leading-tight text-text-primary/90 sm:text-[17px]">
            {awayName}
          </span>
          {crest(awayBadge, awayName, awayColour, 32)}
        </div>
      </div>

      {/* Pitch */}
      <div className="relative mt-4" style={{ perspective: "1400px", perspectiveOrigin: "50% 0%" }}>
        {/* Goal toast */}
        <div
          className="mmt-toast pointer-events-none absolute left-1/2 top-2 z-10 flex items-center gap-2 whitespace-nowrap rounded-full border border-text-primary/10 bg-bg-elevated/95 px-3 py-2 shadow-xl"
          style={{
            opacity: toast ? 1 : 0,
            transform: `translate(-50%, ${toast ? 0 : -12}px)`,
          }}
          aria-hidden="true"
        >
          {toast ? crest(teamOf(toast.side).badge, teamOf(toast.side).name, teamOf(toast.side).colour, 20) : null}
          <span
            className="font-mono text-[10px] font-extrabold tracking-[2px]"
            style={{ color: toast ? teamOf(toast.side).colour : undefined }}
          >
            GOAL
          </span>
          <span className="text-[13px] font-bold text-text-primary/90">{toast?.who}</span>
          {toast?.ownGoal ? (
            <span className="font-mono text-[10px] font-bold text-red-400/85">OG</span>
          ) : null}
          <span className="font-mono text-[12px] font-bold text-text-primary/55">
            {toast ? `${toast.minute}'` : ""}
          </span>
        </div>

        <div className={`mmt-tilt${tilted ? " on" : ""}`}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="block h-auto w-full overflow-visible rounded-[10px]"
            role="img"
            aria-label="Pitch territory, the boundary moves toward the team on top"
          >
            <defs>
              <clipPath id={`${uid}-pitch`}>
                <rect x="0" y="0" width={W} height={H} rx="14" />
              </clipPath>
              <clipPath id={`${uid}-home`}>
                <path ref={homeClipRef} />
              </clipPath>
              <clipPath id={`${uid}-away`}>
                <path ref={awayClipRef} />
              </clipPath>
              <linearGradient id={`${uid}-gh`} x1="0" x2="1">
                <stop offset="0" stopColor="#000" stopOpacity=".35" />
                <stop offset="1" stopColor="#000" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`${uid}-ga`} x1="1" x2="0">
                <stop offset="0" stopColor="#000" stopOpacity=".18" />
                <stop offset="1" stopColor="#000" stopOpacity="0" />
              </linearGradient>
              <radialGradient id={`${uid}-press`}>
                <stop offset="0" stopColor="#fff" stopOpacity=".35" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </radialGradient>
              <pattern id={`${uid}-mow`} width="105" height={H} patternUnits="userSpaceOnUse">
                <rect width="52.5" height={H} fill="#fff" opacity=".035" />
              </pattern>
              <g id={`${uid}-lines`} fill="none" strokeWidth="2.4">
                <rect x="14" y="14" width="1022" height="652" rx="4" />
                <line x1="525" y1="14" x2="525" y2="666" />
                <circle cx="525" cy="340" r="91" />
                <rect x="14" y="138" width="165" height="404" />
                <rect x="871" y="138" width="165" height="404" />
                <rect x="14" y="248" width="55" height="184" />
                <rect x="981" y="248" width="55" height="184" />
                <path d="M179 267 A91 91 0 0 1 179 413" />
                <path d="M871 267 A91 91 0 0 0 871 413" />
                <line x1="14" y1="304" x2="14" y2="376" strokeWidth="7" />
                <line x1="1036" y1="304" x2="1036" y2="376" strokeWidth="7" />
              </g>
            </defs>

            <g clipPath={`url(#${uid}-pitch)`}>
              <rect width={W} height={H} fill={awayColour} />
              <rect width={W} height={H} fill={`url(#${uid}-ga)`} />
              <path ref={homeFillRef} fill={homeColour} />
              <path ref={homeShadeRef} fill={`url(#${uid}-gh)`} />
              <rect width={W} height={H} fill={`url(#${uid}-mow)`} />
              <ellipse
                ref={pressGlowRef}
                cx={W - 120}
                cy="340"
                rx="260"
                ry="220"
                fill={`url(#${uid}-press)`}
                opacity="0"
              />
              <use href={`#${uid}-lines`} stroke={homeLines} clipPath={`url(#${uid}-home)`} />
              <use href={`#${uid}-lines`} stroke={awayLines} clipPath={`url(#${uid}-away)`} />
              <path
                ref={frontGlowRef}
                fill="none"
                stroke="#fff"
                strokeOpacity=".12"
                strokeWidth="18"
                strokeLinecap="round"
              />
              <path
                ref={frontLineRef}
                fill="none"
                stroke="#fff"
                strokeOpacity=".9"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <rect ref={flashRef} width={W} height={H} fill="#fff" opacity="0" />
              <circle ref={ripple1Ref} cy="340" r="0" fill="none" stroke="#fff" strokeWidth="4" opacity="0" />
              <circle ref={ripple2Ref} cy="340" r="0" fill="none" stroke="#fff" strokeWidth="2" opacity="0" />
            </g>
            <rect
              x=".5"
              y=".5"
              width={W - 1}
              height={H - 1}
              rx="14"
              fill="none"
              stroke="rgba(var(--fs-ink-rgb),0.08)"
            />
          </svg>
        </div>
      </div>

      {/* Timeline. The label, minute ticks and goal badges are HTML, not SVG:
          inside a viewBox that scales to the card they rendered at ~6px. */}
      <div className="relative mt-5">
        <p className="mb-1 font-mono text-[9.5px] font-bold uppercase tracking-[1.8px] text-text-primary/35">
          Attacking pressure
        </p>
        <div
          ref={riverWrapRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="relative cursor-pointer select-none"
          style={{ touchAction: "none" }}
        >
          <svg
            viewBox={`0 0 ${RW} ${RH}`}
            className="block h-auto w-full overflow-visible"
            role="img"
            aria-label="Attacking pressure per five minutes, drag to scrub"
          >
            <defs>
              <linearGradient id={`${uid}-rh`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={homeColour} stopOpacity=".85" />
                <stop offset="1" stopColor={homeColour} stopOpacity=".15" />
              </linearGradient>
              <linearGradient id={`${uid}-ra`} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stopColor={awayColour} stopOpacity=".75" />
                <stop offset="1" stopColor={awayColour} stopOpacity=".12" />
              </linearGradient>
              <clipPath id={`${uid}-past`}>
                <rect ref={pastRectRef} x="0" y="0" width="0" height={RH} />
              </clipPath>
            </defs>

            <line
              x1={R_LEFT}
              y1={R_AXIS}
              x2={R_LEFT + R_SPAN}
              y2={R_AXIS}
              stroke="rgba(var(--fs-ink-rgb),0.12)"
            />
            <line
              x1={rx(45)}
              x2={rx(45)}
              y1="26"
              y2="164"
              stroke="rgba(var(--fs-ink-rgb),0.14)"
              strokeDasharray="3 5"
            />

            {/* Ghost of the whole match, filled in as the clock runs */}
            <g opacity=".16">
              <path d={river.homeArea} fill={homeColour} />
              <path d={river.awayArea} fill={awayColour} />
            </g>
            <g clipPath={`url(#${uid}-past)`}>
              <path d={river.homeArea} fill={`url(#${uid}-rh)`} />
              <path d={river.awayArea} fill={`url(#${uid}-ra)`} />
              <path d={river.homeLine} fill="none" stroke={homeColour} strokeWidth="2" />
              <path d={river.awayLine} fill="none" stroke={awayColour} strokeWidth="2" />
            </g>

            {/* Stems up to the goal badges that sit above in HTML */}
            {goals.map((g, i) => (
              <line
                key={`stem-${g.minute}-${i}`}
                x1={rx(g.minute)}
                x2={rx(g.minute)}
                y1={R_AXIS}
                y2={g.side === "home" ? 32 : 158}
                stroke={teamOf(g.side).colour}
                strokeOpacity=".6"
                strokeDasharray="2 3"
              />
            ))}

            <line ref={headRef} y1="22" y2="168" stroke="rgba(var(--fs-ink-rgb),0.75)" strokeWidth="1.5" />
            <circle ref={headDotRef} cy={R_AXIS} r="5" fill={homeColour} />
          </svg>

          {/* Goal badges */}
          {goals.map((g, i) => {
            const team = teamOf(g.side);
            return (
              <div
                key={`goal-${g.minute}-${g.who}-${i}`}
                className="pointer-events-none absolute grid h-[26px] w-[26px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border bg-bg-primary"
                style={{
                  left: `${(rx(g.minute) / RW) * 100}%`,
                  top: g.side === "home" ? "17%" : "83%",
                  borderColor: team.colour,
                }}
                title={`${g.who} ${g.minute}'`}
              >
                {crest(team.badge, team.name, team.colour, 18)}
              </div>
            );
          })}
        </div>

        {/* Minute ticks */}
        <div className="relative mt-1 h-4">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2 font-mono text-[11px] font-bold tabular-nums text-text-primary/40"
              style={{ left: `${(rx(t) / RW) * 100}%` }}
            >
              {t === 45 ? "HT" : t === 90 && endMin === 90 ? "FT" : `${t}'`}
            </span>
          ))}
          {endMin > 90 ? (
            <span
              className="absolute -translate-x-1/2 font-mono text-[11px] font-bold text-text-primary/40"
              style={{ left: `${(rx(endMin) / RW) * 100}%` }}
            >
              FT
            </span>
          ) : null}
        </div>
      </div>

      {/* Controls */}
      <div className="relative mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Pause" : "Play"}
          className="grid h-9 w-9 place-items-center rounded-full border border-text-primary/10 bg-text-primary/[0.03] text-text-primary/75 transition-colors hover:border-text-primary/25 hover:text-text-primary"
        >
          {playing ? (
            <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
              <rect x="3" y="2" width="3" height="10" fill="currentColor" />
              <rect x="8" y="2" width="3" height="10" fill="currentColor" />
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M3 2l9 5-9 5z" fill="currentColor" />
            </svg>
          )}
        </button>
        <button
          type="button"
          onClick={replay}
          className="h-9 rounded-full border border-text-primary/10 bg-text-primary/[0.03] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[1.5px] text-text-primary/75 transition-colors hover:border-text-primary/25 hover:text-text-primary"
        >
          Replay
        </button>
        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={`Playback speed ${speed} times`}
          className="h-9 rounded-full border border-text-primary/10 bg-text-primary/[0.03] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[1.5px] text-text-primary/75 transition-colors hover:border-text-primary/25 hover:text-text-primary"
        >
          {speed}x
        </button>
        <button
          type="button"
          onClick={() => setTilted((v) => !v)}
          aria-pressed={tilted}
          className={`h-9 rounded-full border px-3.5 font-mono text-[10px] font-bold uppercase tracking-[1.5px] transition-colors ${
            tilted
              ? "border-text-primary/20 bg-text-primary/[0.08] text-text-primary"
              : "border-text-primary/10 bg-text-primary/[0.03] text-text-primary/75 hover:border-text-primary/25 hover:text-text-primary"
          }`}
        >
          3D
        </button>
      </div>

      {/* Summary */}
      <div className="relative mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {chips.map((c) => (
          <div
            key={c.l}
            className="rounded-[10px] border border-text-primary/[0.05] bg-text-primary/[0.02] px-3.5 py-3"
          >
            <div className="font-mono text-[19px] font-black leading-none tabular-nums" style={{ color: c.c }}>
              {c.v}
            </div>
            <div className="mt-1.5 truncate font-mono text-[9.5px] font-bold uppercase tracking-[1.6px] text-text-primary/40">
              {c.l}
            </div>
          </div>
        ))}
      </div>

      <p className="relative mt-3 font-mono text-[9.5px] uppercase tracking-[1.2px] text-text-primary/25">
        Pressure weighs shots, key passes, take ons, cards and subs, per 5 minutes
      </p>
    </div>
  );
}
