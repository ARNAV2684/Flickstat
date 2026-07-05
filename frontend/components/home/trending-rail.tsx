"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { TrendingMediaWithTeam } from "@/types/media";

interface Props {
  media: TrendingMediaWithTeam[];
}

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

export function TrendingRail({ media }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(false);

  // Track whether each chevron should be visible based on scroll position.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      setShowLeft(el.scrollLeft > 4);
      setShowRight(el.scrollLeft < maxScroll - 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [media.length]);

  const scrollByCards = (direction: 1 | -1) => {
    const el = scrollRef.current;
    if (!el) return;
    // Scroll by ~80% of viewport so the next batch leads with a sliver of
    // the previous, giving visual continuity instead of a hard page jump.
    el.scrollBy({ left: el.clientWidth * 0.8 * direction, behavior: "smooth" });
  };

  if (media.length === 0) return null;

  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25 mb-3 px-0.5">
        Trending This Week
      </p>

      <div className="relative">
        {/* Scroll container */}
        <div
          ref={scrollRef}
          className="flex gap-3 md:gap-4 overflow-x-auto snap-x snap-mandatory hide-scrollbar px-4 -mx-4 md:px-8 md:-mx-8 pb-2"
        >
          {media.map((m) => (
            <a
              key={m.id}
              href={`https://www.youtube.com/watch?v=${m.youtube_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="group snap-start shrink-0 w-[260px] md:w-[300px]"
            >
              <div className="relative aspect-video overflow-hidden rounded-lg bg-black/40 border border-text-primary/[0.06] transition-all group-hover:border-text-primary/[0.12]">
                {/* YouTube serves Shorts as 16:9 thumbs with pillarbox bars
                    on the sides. Scaling the image crops them out to show
                    just the video content. 16:9 content stays untouched. */}
                <Image
                  src={m.thumbnail_url}
                  alt={m.title}
                  fill
                  sizes="300px"
                  className={`object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                    m.aspect === "9:16" ? "scale-[1.78] group-hover:scale-[1.82]" : ""
                  }`}
                />
                {/* Duration bottom-right */}
                <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-text-primary/90">
                  {formatDuration(m.duration_seconds)}
                </span>
              </div>

              <p className="mt-2 line-clamp-2 text-[12px] md:text-[13px] font-medium text-text-primary/85 leading-snug">
                {m.title}
              </p>
              <p className="mt-0.5 text-[10px] md:text-[11px] text-text-primary/35">
                {m.team_name} · {formatViews(m.view_count)} views
              </p>
            </a>
          ))}
        </div>

        {/* Left chevron — smaller on mobile, native swipe still works */}
        {showLeft && (
          <button
            type="button"
            aria-label="Scroll left"
            onClick={() => scrollByCards(-1)}
            className="flex absolute left-1 md:left-0 top-[36%] -translate-y-1/2 md:-translate-x-1/2 z-10 w-7 h-7 md:w-9 md:h-9 items-center justify-center rounded-full bg-black/70 backdrop-blur-sm ring-1 ring-text-primary/15 text-text-primary/85 hover:bg-black/85 hover:text-text-primary transition-all"
          >
            <svg className="w-3 h-3 md:w-4 md:h-4" viewBox="0 0 16 16" fill="none">
              <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}

        {/* Right chevron */}
        {showRight && (
          <button
            type="button"
            aria-label="Scroll right"
            onClick={() => scrollByCards(1)}
            className="flex absolute right-1 md:right-0 top-[36%] -translate-y-1/2 md:translate-x-1/2 z-10 w-7 h-7 md:w-9 md:h-9 items-center justify-center rounded-full bg-black/70 backdrop-blur-sm ring-1 ring-text-primary/15 text-text-primary/85 hover:bg-black/85 hover:text-text-primary transition-all"
          >
            <svg className="w-3 h-3 md:w-4 md:h-4" viewBox="0 0 16 16" fill="none">
              <path d="M6 4L10 8L6 12" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
