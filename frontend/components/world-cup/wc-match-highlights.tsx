import type { WcMatchHighlight } from "@/types/wc";

/**
 * Match highlights for the WC match page. Mirrors the EPL `MatchHighlightCard`
 * idea (a clickable YouTube card) but the feed is BSD's own `highlights` blob
 * rather than the YouTube Data API — so there's no view-count / duration, and a
 * match can carry several clips. Renders the first as a hero card and any
 * extras as a compact list. The whole section is omitted upstream when empty.
 */

function Thumb({ clip }: { clip: WcMatchHighlight }) {
  // BSD thumbnails are YouTube hqdefault URLs; fall back to the id if absent.
  const src =
    clip.thumbnail ??
    (clip.youtube_id ? `https://i.ytimg.com/vi/${clip.youtube_id}/hqdefault.jpg` : null);
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black/40">
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={clip.title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      )}
      {/* Play glyph */}
      <div className="absolute inset-0 grid place-items-center">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-black/55 backdrop-blur-sm transition-colors group-hover:bg-accent/80">
          <svg viewBox="0 0 24 24" className="h-5 w-5 translate-x-[1px] fill-white">
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
      </div>
    </div>
  );
}

export function WcMatchHighlights({ clips }: { clips: WcMatchHighlight[] }) {
  if (clips.length === 0) return null;
  const [hero, ...rest] = clips;

  return (
    <section>
      <h2 className="mb-3 font-mono text-[11px] uppercase tracking-[2.5px] text-white/25">
        Highlights
      </h2>

      <a
        href={hero.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group block overflow-hidden rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-2.5 transition-all hover:border-white/[0.14] hover:bg-white/[0.03]"
      >
        <div className="max-w-md">
          <Thumb clip={hero} />
        </div>
        <div className="px-1 pb-1 pt-2.5">
          <p className="font-mono text-[10px] uppercase tracking-[2px] text-accent/80">
            Watch on YouTube ▸
          </p>
          <p className="mt-1 line-clamp-2 text-[13px] font-medium text-white/85 md:text-sm">
            {hero.title}
          </p>
        </div>
      </a>

      {rest.length > 0 && (
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {rest.map((clip) => (
            <a
              key={clip.url}
              href={clip.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.012] p-2 transition-all hover:border-white/[0.14] hover:bg-white/[0.03]"
            >
              <div className="w-28 shrink-0">
                <Thumb clip={clip} />
              </div>
              <p className="line-clamp-2 min-w-0 flex-1 text-[12px] text-white/70">
                {clip.title}
              </p>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
