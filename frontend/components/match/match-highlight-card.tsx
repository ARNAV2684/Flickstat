import Image from "next/image";
import type { TrendingMedia } from "@/types/media";

interface Props {
  media: TrendingMedia;
}

function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatViews(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M views`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K views`;
  return `${n} views`;
}

export function MatchHighlightCard({ media }: Props) {
  return (
    <a
      href={`https://www.youtube.com/watch?v=${media.youtube_id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3 md:gap-4 rounded-xl border border-text-primary/[0.08] bg-text-primary/[0.03] p-2.5 md:p-3 transition-all hover:border-text-primary/[0.15] hover:bg-text-primary/[0.06]"
    >
      {/* Thumbnail */}
      <div className="relative w-32 md:w-44 aspect-video shrink-0 overflow-hidden rounded-lg bg-black/40">
        <Image
          src={media.thumbnail_url}
          alt={media.title}
          fill
          sizes="(min-width: 768px) 176px, 128px"
          className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {/* Duration badge */}
        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-text-primary/90">
          {formatDuration(media.duration_seconds)}
        </span>
      </div>

      {/* Right: label + meta */}
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[10px] uppercase tracking-[2px] text-orange-300 dark:text-orange-500/80">
          Watch Highlights ▸
        </p>
        <p className="mt-1 line-clamp-2 text-[13px] font-medium text-text-primary/85 md:text-sm">
          {media.title}
        </p>
        <p className="mt-1 text-[11px] text-text-primary/35 md:text-xs">
          {formatViews(media.view_count)}
        </p>
      </div>
    </a>
  );
}
