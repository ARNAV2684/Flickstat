"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BracketCanvas, type CanvasHandlers } from "./bracket-canvas";
import { ZoomScrubber } from "./zoom-scrubber";
import { Hint } from "./hint";
import {
  ROUND_TABS,
  ZOOM,
  tabCenterX,
  type ZoomLevel,
} from "@/lib/wc/bracket/layout";
import type { RoundKey, TournamentData } from "@/lib/wc/bracket/types";

type TabKey = RoundKey | "GS";

/**
 * Client orchestrator for the semantic-zoom bracket. Owns the two independent
 * axes of control:
 *   • zoom level (density) — −/+ buttons, ctrl/⌘-wheel, pinch; snaps to L1/L2/L3
 *     and preserves the focused round across the change.
 *   • focus (pan) — drag, swipe (native), chevrons, round tabs, lens drag.
 * The lens WIDTH mirrors zoom (more on screen = more zoomed out) and its
 * POSITION mirrors scroll. All bracket data is in `data` — no client fetching.
 */
export function TournamentBracket({ data }: { data: TournamentData }) {
  const [zoomLevel, setZoomLevel] = useState<ZoomLevel>(2);
  const zoomRef = useRef<ZoomLevel>(zoomLevel);
  zoomRef.current = zoomLevel;
  const cfg = ZOOM[zoomLevel];

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const reduced = useRef(false);

  const [metrics, setMetrics] = useState({
    scrollLeft: 0,
    scrollWidth: 1,
    clientWidth: 1,
  });

  // --- metrics (lens geometry + active tabs), rAF-throttled on scroll ---------
  const readMetrics = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setMetrics({
      scrollLeft: el.scrollLeft,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    });
  }, []);

  const rafRef = useRef(0);
  const onScroll = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      readMetrics();
    });
  }, [readMetrics]);

  // --- focus-preserving zoom --------------------------------------------------
  const focusFracRef = useRef(0);
  const captureFocus = useCallback(() => {
    const el = scrollRef.current;
    if (!el || el.scrollWidth <= 0) return;
    focusFracRef.current = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth;
  }, []);

  const changeZoom = useCallback(
    (dir: "in" | "out") => {
      captureFocus();
      setZoomLevel((z) =>
        dir === "in"
          ? ((Math.max(1, z - 1) as ZoomLevel))
          : ((Math.min(3, z + 1) as ZoomLevel)),
      );
    },
    [captureFocus],
  );

  // Restore focus + refresh metrics after a zoom-level re-render.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const target = focusFracRef.current * el.scrollWidth - el.clientWidth / 2;
    el.scrollLeft = Math.max(0, Math.min(target, el.scrollWidth - el.clientWidth));
    readMetrics();
  }, [zoomLevel, readMetrics]);

  // --- mount: reduced-motion + responsive default (L3 on wide screens) --------
  useEffect(() => {
    reduced.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (window.matchMedia("(min-width: 1280px)").matches) {
      captureFocus();
      setZoomLevel(3);
    }
    readMetrics();
    const onResize = () => readMetrics();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [captureFocus, readMetrics]);

  // --- pan helpers ------------------------------------------------------------
  const scrollToX = useCallback((cx: number, smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    const left = Math.max(
      0,
      Math.min(cx - el.clientWidth / 2, el.scrollWidth - el.clientWidth),
    );
    el.scrollTo({ left, behavior: smooth && !reduced.current ? "smooth" : "auto" });
  }, []);

  const focusRound = useCallback(
    (key: TabKey) => scrollToX(tabCenterX(ZOOM[zoomRef.current], key)),
    [scrollToX],
  );

  const step = useCallback(
    (dir: -1 | 1) => {
      const el = scrollRef.current;
      if (!el) return;
      const c = ZOOM[zoomRef.current];
      const center = el.scrollLeft + el.clientWidth / 2;
      const xs = ROUND_TABS.map((t) => ({
        key: t.key as TabKey,
        x: tabCenterX(c, t.key),
      }));
      let nearest = 0;
      let best = Infinity;
      xs.forEach((t, i) => {
        const d = Math.abs(t.x - center);
        if (d < best) {
          best = d;
          nearest = i;
        }
      });
      const ni = Math.max(0, Math.min(xs.length - 1, nearest + dir));
      scrollToX(xs[ni].x);
    },
    [scrollToX],
  );

  const scrubTo = useCallback((frac: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = Math.max(
      0,
      Math.min(frac * el.scrollWidth, el.scrollWidth - el.clientWidth),
    );
  }, []);

  // --- native wheel (ctrl/⌘ = zoom) + keyboard --------------------------------
  const wheelAcc = useRef(0);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      wheelAcc.current += e.deltaY;
      if (wheelAcc.current > 50) {
        changeZoom("out");
        wheelAcc.current = 0;
      } else if (wheelAcc.current < -50) {
        changeZoom("in");
        wheelAcc.current = 0;
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        step(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        step(1);
      } else if (e.key === "+" || e.key === "=") {
        changeZoom("in");
      } else if (e.key === "-" || e.key === "_") {
        changeZoom("out");
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("keydown", onKey);
    };
  }, [changeZoom, step]);

  // --- pointer gestures: mouse drag-pan + 2-finger pinch ----------------------
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragState = useRef({ active: false, moved: false, startX: 0, startLeft: 0 });
  const pinchState = useRef({ active: false, startDist: 0 });

  const dist = () => {
    const pts = [...pointers.current.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
  };

  const handlers: CanvasHandlers = {
    onScroll,
    onPointerDown: (e) => {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.current.size === 2) {
        pinchState.current = { active: true, startDist: dist() };
        dragState.current.active = false;
      } else if (e.pointerType === "mouse") {
        const el = scrollRef.current;
        if (!el) return;
        dragState.current = {
          active: true,
          moved: false,
          startX: e.clientX,
          startLeft: el.scrollLeft,
        };
      }
    },
    onPointerMove: (e) => {
      if (pointers.current.has(e.pointerId))
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pinchState.current.active && pointers.current.size >= 2) {
        const ratio = dist() / pinchState.current.startDist;
        if (ratio > 1.35) {
          changeZoom("in");
          pinchState.current.startDist = dist();
        } else if (ratio < 0.74) {
          changeZoom("out");
          pinchState.current.startDist = dist();
        }
        return;
      }

      if (dragState.current.active) {
        const el = scrollRef.current;
        if (!el) return;
        const dx = e.clientX - dragState.current.startX;
        if (Math.abs(dx) > 4) dragState.current.moved = true;
        el.scrollLeft = dragState.current.startLeft - dx;
      }
    },
    onPointerUp: (e) => {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) pinchState.current.active = false;
      if (pointers.current.size === 0) dragState.current.active = false;
    },
    onPointerLeave: (e) => {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) pinchState.current.active = false;
      if (pointers.current.size === 0) dragState.current.active = false;
    },
    onClickCapture: (e) => {
      if (dragState.current.moved) {
        e.preventDefault();
        e.stopPropagation();
        dragState.current.moved = false;
      }
    },
  };

  // --- derived: lens geometry + active tabs -----------------------------------
  const lensLeft = metrics.scrollLeft / metrics.scrollWidth;
  const lensWidth = metrics.clientWidth / metrics.scrollWidth;
  const atStart = metrics.scrollLeft <= 1;
  const atEnd =
    metrics.scrollLeft >= metrics.scrollWidth - metrics.clientWidth - 1;

  const activeKeys = useMemo(() => {
    const set = new Set<TabKey>();
    const { scrollLeft, clientWidth } = metrics;
    let nearestKey: TabKey = "GS";
    let best = Infinity;
    const center = scrollLeft + clientWidth / 2;
    ROUND_TABS.forEach((t) => {
      const x = tabCenterX(cfg, t.key);
      if (x >= scrollLeft && x <= scrollLeft + clientWidth) set.add(t.key as TabKey);
      const d = Math.abs(x - center);
      if (d < best) {
        best = d;
        nearestKey = t.key as TabKey;
      }
    });
    if (set.size === 0) set.add(nearestKey); // always highlight something
    return set;
  }, [metrics, cfg]);

  return (
    <div>
      <div className="sticky top-2 z-20 mb-5">
        <ZoomScrubber
          zoomLevel={zoomLevel}
          lensLeft={lensLeft}
          lensWidth={lensWidth}
          activeKeys={activeKeys}
          atStart={atStart}
          atEnd={atEnd}
          onFocusRound={focusRound}
          onStep={step}
          onScrubTo={scrubTo}
          onZoom={changeZoom}
        />
      </div>

      <div className="relative -mx-4 md:-mx-8">
        <div className="px-4 md:px-8">
          <BracketCanvas
            data={data}
            cfg={cfg}
            scrollRef={scrollRef}
            handlers={handlers}
          />
        </div>
        {/* edge fades hint there's more to pan to — fade into the page's own
            background so this reads correctly in both themes */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[var(--color-bg-primary)] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--color-bg-primary)] to-transparent" />
      </div>

      <Hint />
    </div>
  );
}
