import Link from "next/link";

export interface ClubOptionPill {
  slug: string;
  name: string;
  matches: number;
}

/**
 * Which club the maps on a player page are showing, for a player who played
 * for two clubs in the season on screen (a January move, a loan ending).
 *
 * Only rendered with two clubs or more. The maps below it (heatmap, pass,
 * defensive, shot and save maps) draw ONE club's matches, never both mixed:
 * a defender's actions for a relegation side and a title side on one pitch
 * describe neither. It defaults to his current club.
 *
 * A link, like SeasonSwitcher, for the same reasons: each club is a server
 * render that caches on its own key, and the URL is shareable ("his Palace
 * heatmap"). It keeps the season; the season switcher drops the club, which
 * is right, because the clubs differ from season to season.
 */
export function ClubSwitcher({
  clubs,
  activeSlug,
  seasonYear,
  className,
}: {
  clubs: ClubOptionPill[];
  activeSlug: string;
  seasonYear: number;
  className?: string;
}) {
  if (clubs.length < 2) return null;
  return (
    <div className={className}>
      <p className="text-eyebrow text-text-primary/35 mb-1.5">Maps for one club</p>
      <div role="group" aria-label="Club" className="flex flex-wrap items-center gap-1.5">
        {clubs.map((c) => {
          const active = c.slug === activeSlug;
          return (
            <Link
              key={c.slug}
              href={`?season=${seasonYear}&club=${c.slug}`}
              scroll={false}
              aria-current={active ? "true" : undefined}
              className={[
                "inline-flex items-baseline gap-1.5 rounded-full border px-3 py-1.5",
                "text-label-small transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30",
                active
                  ? "border-text-primary/15 bg-text-primary/[0.07] text-text-primary"
                  : "border-text-primary/[0.06] text-text-primary/40 hover:bg-text-primary/[0.03] hover:text-text-primary/70",
              ].join(" ")}
            >
              {c.name}
              <span className={active ? "text-text-primary/45" : "text-text-primary/25"}>
                {c.matches} {c.matches === 1 ? "match" : "matches"}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
