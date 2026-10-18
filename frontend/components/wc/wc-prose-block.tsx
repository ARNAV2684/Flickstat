"use client";

import { useState } from "react";

/**
 * Shared collapse/expand shell for original written copy (tournament pulse,
 * match recaps). Collapsed by default so a card of prose doesn't push
 * everything else down the page — but the full text is ALWAYS in the
 * server-rendered HTML; only the visual height is clipped via CSS
 * (max-height), never the DOM content itself. Google explicitly treats
 * accordion/collapsed content the same as fully visible content for
 * indexing and quality review, so this doesn't affect the AdSense content
 * fix — it's a pure UX optimization.
 */
export function WcProseBlock({
  label,
  text,
  collapsedHeight = "4.5rem",
  expandLabel = "Read more",
  accentColorA,
  accentColorB,
}: {
  label: string;
  text: string;
  collapsedHeight?: string;
  expandLabel?: string;
  /** Optional two-team accent (e.g. home/away colours). Falls back to a
   *  single brand-coral glow with no top bar when omitted. */
  accentColorA?: string;
  accentColorB?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const twoTone = Boolean(accentColorA && accentColorB);

  return (
    <div className="animate-fade-in relative overflow-hidden rounded-xl border border-text-primary/[0.08] bg-text-primary/[0.02] p-4 md:p-5">
      {/* Top "kit stripe" — only when a matchup accent pair is given */}
      {twoTone && (
        <div
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{
            background: `linear-gradient(90deg, ${accentColorA} 0%, ${accentColorB} 100%)`,
          }}
        />
      )}

      {/* Ambient accent glow — dual team-colour glows for a matchup, or the
          default single brand-coral "spark" glow used elsewhere on the hub. */}
      {twoTone ? (
        <>
          <div
            className="pointer-events-none absolute -left-8 -top-10 h-28 w-28 rounded-full opacity-[0.14] blur-3xl"
            style={{ background: `radial-gradient(circle, ${accentColorA} 0%, transparent 70%)` }}
          />
          <div
            className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-[0.14] blur-3xl"
            style={{ background: `radial-gradient(circle, ${accentColorB} 0%, transparent 70%)` }}
          />
        </>
      ) : (
        <div
          className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-[0.12] blur-3xl"
          style={{ background: "radial-gradient(circle, #FF4F38 0%, transparent 70%)" }}
        />
      )}

      <p className="relative mb-2 font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/30 md:text-[11px]">
        {label}
      </p>

      <div
        className="relative overflow-hidden transition-[max-height] duration-500 ease-out"
        style={{ maxHeight: expanded ? "600px" : collapsedHeight }}
      >
        <p className="text-[13px] leading-relaxed text-text-primary/70 md:text-sm">
          {text}
        </p>
        {!expanded && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-bg-primary to-transparent" />
        )}
      </div>

      <button
        onClick={() => setExpanded((v) => !v)}
        className="group relative mt-2.5 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[1.5px] text-orange-400 dark:text-orange-500/75 transition-colors hover:text-orange-500 dark:hover:text-orange-500"
      >
        {expanded ? "Show less" : expandLabel}
        <svg
          width="9"
          height="9"
          viewBox="0 0 16 16"
          fill="none"
          className={`transition-transform duration-300 ${expanded ? "rotate-180" : ""}`}
        >
          <path
            d="M4 6l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
