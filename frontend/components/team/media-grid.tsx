"use client";

import Image from "next/image";
import { useState, useSyncExternalStore } from "react";
import type { TrendingMedia, TrendingMediaCategory } from "@/types/media";

interface Props {
  media: TrendingMedia[];
  teamColour: string | null;
}

type Filter = "all" | TrendingMediaCategory;

const FILTER_LABELS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "All" },
  { value: "highlights", label: "Highlights" },
  { value: "interview", label: "Interviews" },
  { value: "shorts", label: "Shorts" },
  { value: "behind_the_scenes", label: "Behind the Scenes" },
];

function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatViews(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return `${n}`;
}

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (days < 1) return "today";
  if (days === 1) return "1d ago";
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

export function MediaGrid({ media, teamColour }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  // Relative time reads the clock, which Next 16 disallows during prerender of a
  // client component. Gate it behind hydration (useSyncExternalStore: false on
  // the server, true on the client) so SSR/prerender skips the Date.now() read
  // and it fills in after hydration — the WC nation pages are fully prerendered,
  // unlike the cold-storage EPL team pages.
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  const filtered = filter === "all" ? media : media.filter((m) => m.category === filter);

  // Hide chips that have zero matching videos so the row stays clean
  const visibleFilters = FILTER_LABELS.filter((f) => {
    if (f.value === "all") return media.length > 0;
    return media.some((m) => m.category === f.value);
  });

  if (media.length === 0) {
    return (
      <div className="rounded-xl border border-text-primary/[0.06] bg-text-primary/[0.02] py-12 text-center">
        <p className="font-mono text-[11px] uppercase tracking-[2px] text-text-primary/30">
          No media yet
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Filter chips */}
      <div className="flex gap-2 overflow-x-auto pb-1 hide-scrollbar mb-4">
        {visibleFilters.map((f) => {
          const isActive = filter === f.value;
          return (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition-all duration-300 whitespace-nowrap border ${
                isActive
                  ? "bg-text-primary/10 text-text-primary border-text-primary/15"
                  : "bg-transparent border-text-primary/5 text-text-primary/30 hover:text-text-primary/50 hover:border-text-primary/10"
              }`}
              style={{
                borderColor: isActive ? (teamColour ?? "rgba(var(--fs-ink-rgb),0.15)") : undefined,
                boxShadow: isActive ? `0 0 20px ${teamColour}15` : undefined,
              }}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
        {filtered.map((m) => (
          <a
            key={m.id}
            href={`https://www.youtube.com/watch?v=${m.youtube_id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group block"
          >
            <div className="relative aspect-video overflow-hidden rounded-lg bg-black/40 border border-text-primary/[0.06] transition-all group-hover:border-text-primary/[0.12]">
              <Image
                src={m.thumbnail_url}
                alt={m.title}
                fill
                sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, 50vw"
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              {/* Duration badge */}
              <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-text-primary/90">
                {formatDuration(m.duration_seconds)}
              </span>
              {/* Shorts marker — 9:16 video shown letterboxed in 16:9 frame */}
              {m.aspect === "9:16" && (
                <span className="absolute top-1.5 left-1.5 rounded bg-orange-400 dark:bg-orange-500/85 px-1.5 py-0.5 font-mono text-[9px] font-bold text-black uppercase tracking-wider">
                  Short
                </span>
              )}
            </div>
            <p className="mt-2 line-clamp-2 text-[12px] md:text-[13px] font-medium text-text-primary/85 leading-snug">
              {m.title}
            </p>
            <p className="mt-0.5 text-[10px] md:text-[11px] text-text-primary/35">
              {formatViews(m.view_count)} views{mounted ? ` · ${relativeTime(m.published_at)}` : ""}
            </p>
          </a>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="mt-6 rounded-xl border border-text-primary/[0.06] bg-text-primary/[0.02] py-8 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[2px] text-text-primary/30">
            No {FILTER_LABELS.find((f) => f.value === filter)?.label.toLowerCase()} content
          </p>
        </div>
      )}
    </div>
  );
}
