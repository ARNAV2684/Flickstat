import Image from "next/image";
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
  if (media.length === 0) return null;

  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-white/25 mb-3 px-0.5">
        Trending This Week
      </p>

      <div className="flex gap-3 md:gap-4 overflow-x-auto snap-x snap-mandatory hide-scrollbar px-4 -mx-4 md:px-8 md:-mx-8 pb-2">
        {media.map((m) => (
          <a
            key={m.id}
            href={`https://www.youtube.com/watch?v=${m.youtube_id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group snap-start shrink-0 w-[260px] md:w-[300px]"
          >
            {/* Thumbnail with team badge corner attribution */}
            <div className="relative aspect-video overflow-hidden rounded-lg bg-black/40 border border-white/[0.06] transition-all group-hover:border-white/[0.12]">
              <Image
                src={m.thumbnail_url}
                alt={m.title}
                fill
                sizes="300px"
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              {/* Team badge top-left */}
              {m.team_badge_url && (
                <div className="absolute top-1.5 left-1.5 w-7 h-7 rounded-full bg-black/70 backdrop-blur-sm p-1 ring-1 ring-white/15">
                  <Image
                    src={m.team_badge_url}
                    alt={m.team_name}
                    width={20}
                    height={20}
                    className="object-contain w-full h-full"
                  />
                </div>
              )}
              {/* Duration bottom-right */}
              <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/90">
                {formatDuration(m.duration_seconds)}
              </span>
            </div>

            <p className="mt-2 line-clamp-2 text-[12px] md:text-[13px] font-medium text-white/85 leading-snug">
              {m.title}
            </p>
            <p className="mt-0.5 text-[10px] md:text-[11px] text-white/35">
              {m.team_name} · {formatViews(m.view_count)} views
            </p>
          </a>
        ))}
      </div>
    </div>
  );
}
