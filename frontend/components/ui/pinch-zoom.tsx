"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/* ═══════════════════════════════════════════════════════════
   PINCH ZOOM — gesture-only zoom and pan for any viz.

   No buttons, no hint: the gestures ARE the interface.
     • Phone   — two-finger pinch zooms about the fingers; once zoomed, one
                 finger pans. At 1× one finger scrolls the page as normal,
                 so the card never traps the scroll.
     • Desktop — trackpad pinch (Chrome/Edge/Firefox send it as ctrl+wheel,
                 Safari as gesture* events). Once zoomed, a two-finger scroll
                 or a mouse drag pans; a scroll that has hit the edge falls
                 through to the page.
     • Both    — a double-tap / double-click resets to 1×.

   The frame (this element) needs its own size — the content layer is
   absolutely positioned to fill it.

   Content reads the live zoom as `--pz-scale` (unitless). Anything that
   should keep its on-screen size while the content grows — a dot, a hit
   area, a label — counter-scales with `scale(calc(1 / var(--pz-scale, 1)))`.
   The transform and the variable are written straight to the DOM, so a
   pinch re-renders nothing; React only hears when the zoomed / not-zoomed
   boundary is crossed.

   Shareable's capture clone finds `[data-pinch-zoom-content]` and puts it
   back to 1×, so an export never carries the user's zoom.
   ═══════════════════════════════════════════════════════════ */

/** Translation is a fraction of the frame, so a resize or a rotation keeps
 *  the same part of the content in view. */
interface View {
  s: number;
  x: number;
  y: number;
}
const IDENTITY: View = { s: 1, x: 0, y: 0 };

/** How far a finger may travel before a tap becomes a pan. */
const DRAG_PX = 6;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 30;

/** Safari's trackpad pinch. Not in lib.dom. */
interface GestureEvent extends UIEvent {
  scale: number;
  clientX: number;
  clientY: number;
}

interface PinchZoomProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  maxScale?: number;
  /** Any change snaps back to 1× — e.g. the viz switched what it shows. */
  resetKey?: unknown;
}

export function PinchZoom({ children, className, style, maxScale = 3, resetKey }: PinchZoomProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const view = useRef<View>(IDENTITY);
  const [zoomed, setZoomed] = useState(false);

  const pointers = useRef(new Map<number, { x: number; y: number; type: string }>());
  /** Baseline for the gesture in progress, re-taken whenever a finger lands or lifts. */
  const gesture = useRef<{ view: View; x: number; y: number; dist: number; moved: boolean } | null>(null);
  /** A pan or pinch just ended — swallow the click it would otherwise fire. */
  const suppressClick = useRef(false);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const safariPinch = useRef<View | null>(null);

  /** Clamp and write to the DOM. No React state — see `apply`. */
  const paint = useCallback(
    (next: View) => {
      const content = contentRef.current;
      if (!content) return;
      const s = Math.min(maxScale, Math.max(1, next.s));
      // Content is the frame's size scaled by s from the top-left, so it
      // covers the frame as long as it is shifted no more than (s - 1).
      const v = {
        s,
        x: Math.min(0, Math.max(1 - s, next.x)),
        y: Math.min(0, Math.max(1 - s, next.y)),
      };
      view.current = v;
      content.style.transform = `translate(${v.x * 100}%, ${v.y * 100}%) scale(${v.s})`;
      content.style.setProperty("--pz-scale", String(v.s));
    },
    [maxScale],
  );

  const apply = useCallback(
    (next: View) => {
      paint(next);
      // Bails out unless the 1× boundary was crossed.
      setZoomed(view.current.s > 1.001);
    },
    [paint],
  );

  /** Frame-relative point as a 0..1 fraction. */
  const local = useCallback((clientX: number, clientY: number) => {
    const r = frameRef.current!.getBoundingClientRect();
    return { x: (clientX - r.left) / r.width, y: (clientY - r.top) / r.height, w: r.width, h: r.height };
  }, []);

  /** Scale `from` to `s`, keeping the content point under (fx, fy) fixed. */
  const zoomAbout = useCallback(
    (from: View, s: number, fx: number, fy: number) => {
      const k = Math.min(maxScale, Math.max(1, s)) / from.s;
      apply({ s: from.s * k, x: fx - (fx - from.x) * k, y: fy - (fy - from.y) * k });
    },
    [apply, maxScale],
  );

  // resetKey: the flag resets during render, the DOM right after it.
  const [prevKey, setPrevKey] = useState(resetKey);
  if (!Object.is(prevKey, resetKey)) {
    setPrevKey(resetKey);
    setZoomed(false);
  }
  useLayoutEffect(() => {
    paint(IDENTITY);
  }, [resetKey, paint]);

  /* ─── Pointer: pinch, pan, double-tap ─── */
  const rebaseline = () => {
    const pts = [...pointers.current.values()];
    if (!pts.length) {
      gesture.current = null;
      return;
    }
    const x = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const y = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    gesture.current = { view: view.current, x, y, dist, moved: gesture.current?.moved ?? false };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!pointers.current.size) suppressClick.current = false;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    rebaseline();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    const g = gesture.current;
    if (!p || !g) return;
    p.x = e.clientX;
    p.y = e.clientY;

    const pts = [...pointers.current.values()];
    const x = pts.reduce((a, q) => a + q.x, 0) / pts.length;
    const y = pts.reduce((a, q) => a + q.y, 0) / pts.length;

    if (!g.moved) {
      // One pointer at 1× is the page's (scroll) or the content's (click) —
      // never ours. Two pointers are always a pinch.
      if (pts.length < 2 && view.current.s <= 1.001) return;
      if (pts.length < 2 && Math.hypot(x - g.x, y - g.y) < DRAG_PX) return;
      g.moved = true;
      // Capture only now: capturing on pointerdown would retarget the
      // click of a plain tap to the frame and the content would never see it.
      for (const id of pointers.current.keys()) frameRef.current?.setPointerCapture?.(id);
    }

    const f = local(x, y);
    const start = local(g.x, g.y);
    const s = pts.length > 1 && g.dist > 0 ? g.view.s * (Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / g.dist) : g.view.s;
    const k = Math.min(maxScale, Math.max(1, s)) / g.view.s;
    // The content point that was under the gesture's start centre follows
    // the current centre — so a pinch both zooms and pans, like a map.
    apply({ s: g.view.s * k, x: f.x - (start.x - g.view.x) * k, y: f.y - (start.y - g.view.y) * k });
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const g = gesture.current;
    pointers.current.delete(e.pointerId);

    if (g?.moved) {
      suppressClick.current = true;
      lastTap.current = null;
    } else if (e.type === "pointerup" && !pointers.current.size) {
      const now = performance.now();
      const prev = lastTap.current;
      if (prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < DOUBLE_TAP_PX) {
        lastTap.current = null;
        if (view.current.s > 1.001) apply(IDENTITY);
      } else {
        lastTap.current = { t: now, x: e.clientX, y: e.clientY };
      }
    }
    // Re-taken from whoever is still down — a finger lifting mid-pinch
    // carries `moved` over, so it leaves a pan, not a fresh tap.
    rebaseline();
  };

  /* ─── Native listeners: these need passive: false to preventDefault ─── */
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    // touch-action only applies to a gesture's start, so a second finger
    // landing on a pan-y frame could still scroll the page. Block it here.
    const onTouchMove = (e: TouchEvent) => {
      if (e.cancelable && (e.touches.length > 1 || view.current.s > 1.001)) e.preventDefault();
    };

    const onWheel = (e: WheelEvent) => {
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? frame.clientHeight : 1;
      const v = view.current;
      if (e.ctrlKey) {
        // Trackpad pinch (and ctrl+wheel). Always ours — the alternative is
        // the browser zooming the whole page.
        e.preventDefault();
        const p = local(e.clientX, e.clientY);
        // A trackpad sends small deltas; a ctrl+mouse-wheel notch is ~100,
        // so cap each event or one notch jumps straight to max.
        const d = Math.max(-40, Math.min(40, e.deltaY * unit));
        zoomAbout(v, v.s * Math.exp(-d * 0.01), p.x, p.y);
        return;
      }
      if (v.s <= 1.001) return;
      const p = local(e.clientX, e.clientY);
      const before = { ...v };
      apply({ s: v.s, x: v.x - (e.deltaX * unit) / p.w, y: v.y - (e.deltaY * unit) / p.h });
      // Only hold the scroll while there is somewhere left to pan; at the
      // edge it goes back to the page.
      if (view.current.x !== before.x || view.current.y !== before.y) e.preventDefault();
    };

    const onGestureStart = (e: Event) => {
      e.preventDefault();
      // iOS fires these for a finger pinch too; the pointer path owns that.
      safariPinch.current = pointers.current.size ? null : view.current;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const from = safariPinch.current;
      if (!from) return;
      const g = e as GestureEvent;
      const p = local(g.clientX, g.clientY);
      zoomAbout(from, from.s * g.scale, p.x, p.y);
    };
    const onGestureEnd = (e: Event) => {
      e.preventDefault();
      safariPinch.current = null;
    };

    frame.addEventListener("touchmove", onTouchMove, { passive: false });
    frame.addEventListener("wheel", onWheel, { passive: false });
    frame.addEventListener("gesturestart", onGestureStart);
    frame.addEventListener("gesturechange", onGestureChange);
    frame.addEventListener("gestureend", onGestureEnd);
    return () => {
      frame.removeEventListener("touchmove", onTouchMove);
      frame.removeEventListener("wheel", onWheel);
      frame.removeEventListener("gesturestart", onGestureStart);
      frame.removeEventListener("gesturechange", onGestureChange);
      frame.removeEventListener("gestureend", onGestureEnd);
    };
  }, [apply, local, zoomAbout]);

  return (
    <div
      ref={frameRef}
      className={className}
      style={{
        ...style,
        // At 1× a vertical swipe is the page's; zoomed, every touch is ours.
        touchAction: zoomed ? "none" : "pan-y",
        cursor: zoomed ? "grab" : undefined,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={(e) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      <div ref={contentRef} data-pinch-zoom-content="" className="absolute inset-0" style={{ transformOrigin: "0 0" }}>
        {children}
      </div>
    </div>
  );
}
