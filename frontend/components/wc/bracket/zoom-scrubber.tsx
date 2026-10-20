"use client";

import { useRef } from "react";
import { ROUND_TABS, type ZoomLevel } from "@/lib/wc/bracket/layout";
import type { RoundKey } from "@/lib/wc/bracket/types";

/**
 * The semantic-zoom control: a minimap of the timeline. Two rows —
 *  1) round tabs (GS · R32 · R16 · QF · SF · F); the in-focus ones are bright,
 *     tapping one pans that round into focus (zoom unchanged);
 *  2) a lens track whose lens WIDTH = zoom level (wider = more on screen = more
 *     zoomed out) and POSITION = scroll; chevrons step one round; −/+ step zoom.
 * Purely presentational — all state lives in the orchestrator.
 */

type TabKey = RoundKey | "GS";

export interface ScrubberProps {
  zoomLevel: ZoomLevel;
  /** Lens geometry as fractions of total content width (0..1). */
  lensLeft: number;
  lensWidth: number;
  activeKeys: Set<TabKey>;
  atStart: boolean;
  atEnd: boolean;
  onFocusRound: (key: TabKey) => void;
  onStep: (dir: -1 | 1) => void;
  /** Desired lens-left as a fraction of content width (0..1). */
  onScrubTo: (frac: number) => void;
  onZoom: (dir: "in" | "out") => void;
}

function ChevronButton({
  dir,
  disabled,
  onClick,
}: {
  dir: -1 | 1;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={dir === -1 ? "Focus previous round" : "Focus next round"}
      className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-text-primary/10 bg-text-primary/[0.03] text-text-primary/60 transition hover:bg-text-primary/[0.07] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-25"
    >
      <span className="text-[13px] leading-none">{dir === -1 ? "‹" : "›"}</span>
    </button>
  );
}

export function ZoomScrubber({
  zoomLevel,
  lensLeft,
  lensWidth,
  activeKeys,
  atStart,
  atEnd,
  onFocusRound,
  onStep,
  onScrubTo,
  onZoom,
}: ScrubberProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef({ active: false, startX: 0, startLeft: 0 });

  const onLensDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { active: true, startX: e.clientX, startLeft: lensLeft };
  };
  const onLensMove = (e: React.PointerEvent) => {
    if (!drag.current.active) return;
    const track = trackRef.current;
    if (!track) return;
    const w = track.getBoundingClientRect().width || 1;
    const deltaFrac = (e.clientX - drag.current.startX) / w;
    onScrubTo(drag.current.startLeft + deltaFrac);
  };
  const onLensUp = () => {
    drag.current.active = false;
  };

  return (
    <div className="rounded-[12px] border border-text-primary/[0.06] bg-bg-card/90 dark:bg-greys-800/90 px-3 py-2.5 backdrop-blur-md">
      {/* Row 1 — round tabs */}
      <div className="flex items-center justify-between">
        {ROUND_TABS.map((t) => {
          const active = activeKeys.has(t.key as TabKey);
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => onFocusRound(t.key as TabKey)}
              aria-label={`Focus ${t.full}`}
              aria-pressed={active}
              className={`rounded px-1.5 py-0.5 font-mono text-[12px] uppercase tracking-[1.5px] transition-colors ${
                active ? "text-text-primary" : "text-text-primary/35 hover:text-text-primary/60"
              }`}
            >
              {t.short}
            </button>
          );
        })}
      </div>

      {/* Row 2 — lens track + chevrons + zoom buttons */}
      <div className="mt-2.5 flex items-center gap-2">
        <ChevronButton dir={-1} disabled={atStart} onClick={() => onStep(-1)} />

        <div
          ref={trackRef}
          role="slider"
          aria-label="Bracket focus"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(lensLeft * 100)}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") onStep(-1);
            else if (e.key === "ArrowRight") onStep(1);
          }}
          className="relative h-7 flex-1 overflow-hidden rounded-md border border-text-primary/[0.05] bg-text-primary/[0.03]"
        >
          <div
            onPointerDown={onLensDown}
            onPointerMove={onLensMove}
            onPointerUp={onLensUp}
            onPointerCancel={onLensUp}
            className="absolute inset-y-0 cursor-grab touch-none rounded-md border active:cursor-grabbing"
            style={{
              left: `${Math.max(0, Math.min(1, lensLeft)) * 100}%`,
              width: `${Math.max(0.06, Math.min(1, lensWidth)) * 100}%`,
              borderColor: "#F5C51866",
              background: "#F5C5181f",
            }}
          />
        </div>

        <ChevronButton dir={1} disabled={atEnd} onClick={() => onStep(1)} />

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onZoom("out")}
            disabled={zoomLevel === 3}
            aria-label="Zoom out"
            className="grid h-7 w-7 place-items-center rounded-md border border-text-primary/10 bg-text-primary/[0.03] text-[15px] leading-none text-text-primary/70 transition hover:bg-text-primary/[0.07] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-25"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => onZoom("in")}
            disabled={zoomLevel === 1}
            aria-label="Zoom in"
            className="grid h-7 w-7 place-items-center rounded-md border border-text-primary/10 bg-text-primary/[0.03] text-[15px] leading-none text-text-primary/70 transition hover:bg-text-primary/[0.07] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-25"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}
