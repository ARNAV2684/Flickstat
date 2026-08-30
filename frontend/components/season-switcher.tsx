import Link from "next/link";

/**
 * The shape any season list needs to drive this switcher. PlayerSeason and
 * TeamSeason both satisfy it structurally (PlayerSeason carries extra
 * events/has_events fields this component never reads).
 */
export interface SeasonOption {
  competition_code: string;
  season_start_year: number;
  season_label: string;
  matches: number;
}

/**
 * The season a player or team profile is showing, and how to change it.
 *
 * WHY THIS IS A LINK AND NOT CLIENT STATE
 *
 * Switching season is a genuine refetch: every panel on the page -- shot map,
 * heatmap, pass map, stats, appearances -- is a separate server query scoped to
 * that season. Holding the choice in client state would mean either shipping
 * both seasons to the browser or refetching from the client and losing the
 * `"use cache"` layer entirely.
 *
 * As a search param it stays a server render, each season caches on its own
 * key, and the URL is shareable -- "here is his 2025/26 shot map" is a link
 * rather than an instruction.
 *
 * WHY THE MATCH COUNT IS ON THE PILL
 *
 * 2026/27 is ten matches old. A shot map with two dots on it reads as broken
 * unless something says how much football it covers, and the honest place to
 * say it is next to the season it belongs to -- not in a footnote under a
 * chart someone has already misread.
 */
export function SeasonSwitcher({
  seasons,
  activeYear,
  className,
}: {
  seasons: SeasonOption[];
  activeYear: number;
  className?: string;
}) {
  // One season is not a choice. Render it as a plain label so the page still
  // says which season it is showing, without offering a control that does
  // nothing -- which is what a single disabled pill would be.
  if (seasons.length <= 1) {
    const only = seasons[0];
    if (!only) return null;
    return (
      <p
        className={`font-mono text-[11px] uppercase tracking-[1.4px] text-text-primary/35 ${className ?? ""}`}
      >
        {only.season_label} · {only.matches} {only.matches === 1 ? "match" : "matches"}
      </p>
    );
  }

  return (
    <div
      role="group"
      aria-label="Season"
      className={`flex flex-wrap items-center gap-1.5 ${className ?? ""}`}
    >
      {seasons.map((s) => {
        const active = s.season_start_year === activeYear;
        return (
          <Link
            key={`${s.competition_code}-${s.season_start_year}`}
            href={`?season=${s.season_start_year}`}
            scroll={false}
            aria-current={active ? "true" : undefined}
            className={[
              "inline-flex items-baseline gap-1.5 rounded-full border px-3 py-1.5",
              "font-mono text-[11px] uppercase tracking-[1.2px] transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30",
              active
                ? "border-text-primary/15 bg-text-primary/[0.07] font-extrabold text-text-primary"
                : "border-text-primary/[0.06] font-semibold text-text-primary/40 hover:bg-text-primary/[0.03] hover:text-text-primary/70",
            ].join(" ")}
          >
            {s.season_label}
            <span className={active ? "text-text-primary/45" : "text-text-primary/25"}>
              {s.matches}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
