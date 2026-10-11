"use client";

import { useState } from "react";
import type { WcMatchHighlight } from "@/types/wc";

/**
 * Match highlights for the WC match page. Mirrors the EPL `MatchHighlightCard`
 * look — a compact horizontal thumbnail + title row — rather than one oversized
 * hero. The BSD `highlights` feed can carry several clips, so we show the first
 * few and reveal the rest behind a "Show more" toggle. No view-count / duration
 * (BSD's feed, not the YouTube Data API). Section is omitted upstream when empty.
 */

const INITIAL = 2;

function HighlightCard({ clip }: { clip: WcMatchHighlight }) {
  const thumb =
    clip.thumbnail ??
    (clip.youtube_id ? `https://i.ytimg.com/vi/${clip.youtube_id}/hqdefault.jpg` : null);
  return (
    <a
      href={clip.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3 rounded-xl border border-text-primary/[0.08] bg-text-primary/[0.03] p-2.5 transition-all hover:border-text-primary/[0.15] hover:bg-text-primary/[0.06] md:gap-4 md:p-3"
    >
      <div className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-black/40 md:w-44">
        {thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumb}
            alt={clip.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        )}
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-black/55 backdrop-blur-sm transition-colors group-hover:bg-orange-300 dark:group-hover:bg-orange-500/80">
            <svg viewBox="0 0 24 24" className="h-4 w-4 translate-x-[1px] fill-text-primary">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="font-mono text-[10px] uppercase tracking-[2px] text-orange-300 dark:text-orange-500/80">
          Watch on YouTube ▸
        </p>
        <p className="mt-1 line-clamp-2 text-[13px] font-medium text-text-primary/85 md:text-sm">
          {clip.title}
        </p>
      </div>
    </a>
  );
}

export function WcMatchHighlights({ clips }: { clips: WcMatchHighlight[] }) {
  const [showAll, setShowAll] = useState(false);
  if (clips.length === 0) return null;

  const visible = showAll ? clips : clips.slice(0, INITIAL);
  const hidden = clips.length - INITIAL;

  return (
    <section>
      <h2 className="mb-3 font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25">
        Highlights
      </h2>

      <div className="flex flex-col gap-2">
        {visible.map((clip) => (
          <HighlightCard key={clip.url} clip={clip} />
        ))}
      </div>

      {!showAll && hidden > 0 && (
        <button
          onClick={() => setShowAll(true)}
          className="mt-2 w-full rounded-xl border border-text-primary/[0.06] bg-text-primary/[0.012] py-2 font-mono text-[11px] uppercase tracking-[2px] text-text-primary/45 transition-colors hover:border-text-primary/[0.12] hover:text-text-primary/70"
        >
          Show {hidden} more
        </button>
      )}
    </section>
  );
}
