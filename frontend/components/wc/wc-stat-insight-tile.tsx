"use client";

import { useRef, useState } from "react";

export interface TileInsight {
  label: string;
  value: string;
  bar?: number;
  sub?: string;
  sentiment?: "positive" | "negative" | "neutral";
}

export interface TileData {
  label: string;
  value: string | number;
  insight?: TileInsight;
}

const HEADER_CLEARANCE = 110;
const TOOLTIP_EST_HEIGHT = 160;
const TOOLTIP_GAP = 12;

function insightColor(sentiment?: TileInsight["sentiment"]) {
  return sentiment === "positive"
    ? "#4CAF50"
    : sentiment === "negative"
      ? "#F44336"
      : "#FF4F38";
}

function InsightBar({ ratio, color }: { ratio: number; color: string }) {
  return (
    <div className="mt-2.5 h-[3px] rounded-full bg-text-primary/[0.07]">
      <div
        className="h-full rounded-full"
        style={{
          width: `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`,
          backgroundColor: color,
          opacity: 0.65,
        }}
      />
    </div>
  );
}

/* ── Desktop hover tooltip ─────────────────────────────────────────── */

function InsightTooltip({
  insight,
  position,
}: {
  insight: TileInsight;
  position: "above" | "below";
}) {
  const color = insightColor(insight.sentiment);

  return (
    // Fixed-dark floating tooltip (not the page card) — stays dark in both
    // themes for contrast, so its own text stays literal white regardless.
    <div className="relative rounded-[var(--radius-card)] border border-white/[0.08] bg-[#242122] shadow-[0_8px_32px_rgba(0,0,0,0.6)] px-3.5 py-3 w-60 pointer-events-none">
      {position === "below" ? (
        <div className="absolute top-[-5px] left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-[#242122] border-l border-t border-white/[0.08] rotate-45" />
      ) : (
        <div className="absolute bottom-[-5px] left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-[#242122] border-r border-b border-white/[0.08] rotate-45" />
      )}

      <p className="font-mono text-[12px] uppercase tracking-[2px] text-white/30 mb-2">
        {insight.label}
      </p>
      <p
        className="font-mono text-[24px] font-black tabular-nums leading-none"
        style={{ color }}
      >
        {insight.value}
      </p>
      {insight.bar != null && <InsightBar ratio={insight.bar} color={color} />}
      {insight.sub && (
        <p className="font-mono text-[14px] text-white/35 mt-2 leading-snug">
          {insight.sub}
        </p>
      )}
    </div>
  );
}

/* ── Mobile inline expand panel ────────────────────────────────────── */

function InsightPanel({ insight }: { insight: TileInsight }) {
  const color = insightColor(insight.sentiment);

  return (
    <div className="mt-2.5 pt-2.5 border-t border-text-primary/[0.06]">
      <p className="font-mono text-[9px] uppercase tracking-[2px] text-text-primary/30 mb-1.5">
        {insight.label}
      </p>
      <p
        className="font-mono text-[20px] font-black tabular-nums leading-none"
        style={{ color }}
      >
        {insight.value}
      </p>
      {insight.bar != null && <InsightBar ratio={insight.bar} color={color} />}
      {insight.sub && (
        <p className="font-mono text-[11px] text-text-primary/35 mt-1.5 leading-snug">
          {insight.sub}
        </p>
      )}
    </div>
  );
}

/* ── Plain tile (no insight) ───────────────────────────────────────── */

function PlainTile({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.05] bg-text-primary/[0.02] px-3 py-2.5">
      <div className="font-mono text-[18px] font-black text-text-primary leading-none tabular-nums">
        {value}
      </div>
      <div className="font-mono text-[11px] uppercase tracking-wide text-text-primary/35 mt-1.5">
        {label}
      </div>
    </div>
  );
}

/* ── Interactive insight tile ──────────────────────────────────────── */

function StatInsightTile({
  value,
  label,
  insight,
  isExpanded,
  onToggle,
}: {
  value: string | number;
  label: string;
  insight: TileInsight;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const tileRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [tooltipPos, setTooltipPos] = useState<"above" | "below">("above");

  const handleMouseEnter = () => {
    if (tileRef.current) {
      const { top } = tileRef.current.getBoundingClientRect();
      setTooltipPos(
        top - TOOLTIP_GAP - TOOLTIP_EST_HEIGHT < HEADER_CLEARANCE
          ? "below"
          : "above",
      );
    }
    setHovered(true);
  };

  const active = hovered || isExpanded;

  return (
    <div
      ref={tileRef}
      className="relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setHovered(false)}
      onClick={onToggle}
    >
      {/* Desktop hover tooltip — hidden on touch devices */}
      {hovered && (
        <div
          className={`hidden md:block absolute left-1/2 -translate-x-1/2 z-30 ${
            tooltipPos === "above" ? "bottom-full mb-3" : "top-full mt-3"
          }`}
        >
          <InsightTooltip insight={insight} position={tooltipPos} />
        </div>
      )}

      <div
        className={`rounded-[var(--radius-card)] border px-3 py-2.5 transition-colors cursor-pointer select-none ${
          active
            ? "border-text-primary/[0.10] bg-text-primary/[0.04]"
            : "border-text-primary/[0.05] bg-text-primary/[0.02]"
        }`}
      >
        {/* Accent dot — signals "tap for more" */}
        <div className="absolute top-2 right-2 w-[5px] h-[5px] rounded-full bg-orange-500 opacity-60" />

        <div className="font-mono text-[18px] font-black text-text-primary leading-none tabular-nums">
          {value}
        </div>
        <div className="font-mono text-[11px] uppercase tracking-wide text-text-primary/35 mt-1.5">
          {label}
        </div>

        {/* Mobile inline expand — visible below md */}
        {isExpanded && (
          <div className="md:hidden">
            <InsightPanel insight={insight} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Tile group with one-at-a-time expand state ────────────────────── */

export function TileGroup({
  heading,
  tiles,
}: {
  heading: string;
  tiles: TileData[];
}) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const toggle = (key: string) =>
    setExpandedKey((prev) => (prev === key ? null : key));

  return (
    <div>
      <h3 className="font-mono text-[16px] uppercase tracking-[2px] text-text-primary/20 mb-2">
        {heading}
      </h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 overflow-visible">
        {tiles.map((t) =>
          t.insight ? (
            <StatInsightTile
              key={t.label}
              label={t.label}
              value={t.value}
              insight={t.insight}
              isExpanded={expandedKey === t.label}
              onToggle={() => toggle(t.label)}
            />
          ) : (
            <PlainTile key={t.label} label={t.label} value={t.value} />
          ),
        )}
      </div>
    </div>
  );
}
