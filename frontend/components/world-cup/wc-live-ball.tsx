"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

/**
 * Live ball view. Renders a pitch with the ball's recent trajectory (the
 * `coordinates` polyline from BSD's livedata feed), a comet-style marker, and
 * the current situation + commentary. Reads `wc_live_ball` (one row per match).
 *
 * Staying current without a manual refresh has two parts:
 *   1. Supabase Realtime on `wc_live_ball` pushes each new tick (same channel
 *      mechanism as the live score in WcLiveRegion), PLUS a lightweight
 *      visibility-aware poll as a safety net so a missed realtime frame never
 *      leaves the ball frozen until the user reloads.
 *   2. The marker is TWEENED toward each new position with requestAnimationFrame
 *      (respecting prefers-reduced-motion), so the ball visibly glides in real
 *      time instead of snapping between discrete ticks.
 *
 * Renders nothing until ball data exists, so it's invisible pre-kickoff and for
 * matches without the live feed.
 */

interface BallData {
  coordinates: { x: number; y: number }[] | null;
  side: string | null;
  situation: string | null;
  commentary: string | null;
  minute: number | null;
}

export interface WcLiveBallProps {
  lensMatchId: string;
  homeColour?: string;
  awayColour?: string;
}

// Pitch in SVG units (standard 105×68 ratio). BSD coordinates are 0–100 on
// both axes, so scale each onto the pitch.
const PW = 105;
const PH = 68;
const sx = (x: number) => (x / 100) * PW;
const sy = (y: number) => (y / 100) * PH;

// How long the marker takes to glide to a freshly-received position.
const TWEEN_MS = 850;
// Safety-net poll: we *check* every POLL_MS, but only actually hit the DB when
// realtime has been silent for STALE_MS — so when realtime is healthy (the
// normal case) the fallback never queries and adds ~zero load. It only fires
// when a realtime frame is genuinely missed, keeping the ball fresh with no
// manual refresh.
const POLL_MS = 3000;
const STALE_MS = 5000;

const SITUATION_LABEL: Record<string, string> = {
  safe: "In play",
  attack: "Attack",
  dangerous_attack: "Dangerous attack",
  freekick: "Free kick",
  corner: "Corner",
  goalkick: "Goal kick",
  throwin: "Throw-in",
  penalty: "Penalty",
  goal: "Goal!",
  shot: "Shot",
  match_ended: "Full time",
};

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export function WcLiveBall({
  lensMatchId,
  homeColour = "#f5c518",
  awayColour = "#38bdf8",
}: WcLiveBallProps) {
  const [ball, setBall] = useState<BallData | null>(null);

  // ── Data: initial fetch + Realtime + a visibility-aware safety-net poll ──
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    // Timestamp of the last position we received (realtime OR poll). The poll
    // uses it to stay idle while realtime is flowing.
    let lastUpdate = 0;

    const fetchBall = () =>
      supabase
        .from("wc_live_ball")
        .select("coordinates, side, situation, commentary, minute")
        .eq("lens_wc_match_id", lensMatchId)
        .maybeSingle()
        .then(({ data }) => {
          if (!cancelled && data) {
            setBall(data as BallData);
            lastUpdate = Date.now();
          }
        });

    fetchBall();

    const channel = supabase
      .channel(`wc-ball-${lensMatchId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wc_live_ball", filter: `lens_wc_match_id=eq.${lensMatchId}` },
        (payload) => {
          setBall(payload.new as BallData);
          lastUpdate = Date.now();
        },
      )
      .subscribe();

    // Adaptive safety-net poll: only queries when realtime has gone quiet
    // (>STALE_MS) and the tab is visible — so it stays idle during healthy
    // realtime and only steps in to cover a missed frame. No manual refresh.
    let pollId: ReturnType<typeof setInterval> | undefined;
    const startPoll = () => {
      stopPoll();
      pollId = setInterval(() => {
        if (document.visibilityState === "visible" && Date.now() - lastUpdate > STALE_MS) {
          fetchBall();
        }
      }, POLL_MS);
    };
    const stopPoll = () => {
      if (pollId) clearInterval(pollId);
      pollId = undefined;
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchBall();
        startPoll();
      } else {
        stopPoll();
      }
    };
    startPoll();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      stopPoll();
      document.removeEventListener("visibilitychange", onVisibility);
      supabase.removeChannel(channel);
    };
  }, [lensMatchId]);

  // ── Motion: glide the marker toward the newest position each tick ──
  const coords = ball?.coordinates ?? [];
  const target = coords.length > 0 ? coords[coords.length - 1] : null;

  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const posRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | undefined>(undefined);
  const tx = target?.x ?? null;
  const ty = target?.y ?? null;

  useEffect(() => {
    if (tx == null || ty == null) return;
    const dest = { x: tx, y: ty };

    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const from = posRef.current;
    if (reduce || !from) {
      posRef.current = dest;
      setPos(dest);
      return;
    }

    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / TWEEN_MS);
      const e = easeOutCubic(t);
      const next = { x: from.x + (dest.x - from.x) * e, y: from.y + (dest.y - from.y) * e };
      posRef.current = next;
      setPos(next);
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    };
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [tx, ty]);

  if (!ball || !target) return null;

  const marker = pos ?? target;
  const ballColour = ball.side === "away" ? awayColour : homeColour;
  const path = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${sx(c.x).toFixed(1)} ${sy(c.y).toFixed(1)}`)
    .join(" ");
  const situationText =
    (ball.situation && (SITUATION_LABEL[ball.situation] ?? ball.situation)) || "In play";

  return (
    <section className="rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-5">
      <div className="mb-3 flex items-center justify-between">
        <span className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[2px] text-white/45">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" />
          Live ball
        </span>
        <span className="font-mono text-[11px] uppercase tracking-wide text-white/45">
          {situationText}
          {ball.minute != null ? ` · ${ball.minute}'` : ""}
        </span>
      </div>

      <svg viewBox={`-2 -2 ${PW + 4} ${PH + 4}`} className="w-full" role="img" aria-label="Live ball position">
        {/* pitch */}
        <rect x={0} y={0} width={PW} height={PH} rx={1.5} fill="#0f2a17" stroke="rgba(255,255,255,0.14)" strokeWidth={0.4} />
        <line x1={PW / 2} y1={0} x2={PW / 2} y2={PH} stroke="rgba(255,255,255,0.12)" strokeWidth={0.4} />
        <circle cx={PW / 2} cy={PH / 2} r={9.15} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={0.4} />
        {/* penalty boxes */}
        <rect x={0} y={PH / 2 - 20.16} width={16.5} height={40.32} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={0.4} />
        <rect x={PW - 16.5} y={PH / 2 - 20.16} width={16.5} height={40.32} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={0.4} />

        {/* ball trajectory (recent path) */}
        {coords.length > 1 && (
          <path d={path} fill="none" stroke={ballColour} strokeWidth={0.7} strokeOpacity={0.55} strokeLinejoin="round" strokeLinecap="round" />
        )}
        {/* animated ball position — glides to each new tick */}
        <circle cx={sx(marker.x)} cy={sy(marker.y)} r={2.6} fill={ballColour} fillOpacity={0.18} />
        <circle cx={sx(marker.x)} cy={sy(marker.y)} r={1.9} fill={ballColour}>
          <animate attributeName="r" values="1.9;2.6;1.9" dur="1.5s" repeatCount="indefinite" />
        </circle>
      </svg>

      {ball.commentary && (
        <p className="mt-3 text-center text-[13px] italic text-white/55">{ball.commentary}</p>
      )}
    </section>
  );
}
