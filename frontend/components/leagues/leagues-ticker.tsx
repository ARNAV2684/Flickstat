import { InfiniteSlider } from "@/components/motion-primitives/infinite-slider";
import { getCompetitions, type Competition } from "@/lib/queries/competitions";

/**
 * Leagues marquee — the `/leagues/*` counterpart to the WC fixtures ticker
 * (WcFixturesTicker). Same chrome (fixed-height bar, blur + border, gradient
 * bg + dark overlay, InfiniteSlider underneath) so the two read as one
 * ticker slot that swaps by route (see SiteTicker) — stickiness itself is
 * owned by the shared wrapper in app/layout.tsx, not this component.
 *
 * The chips used to be a hardcoded list carrying hand-written statuses
 * ("Coming soon", "Researching"). Those were stale in the most visible place
 * on the page: the bar sat above the header announcing La Liga as "Coming
 * soon" while its squads were actively being ingested, and teased "European
 * nights — Researching", which is not a competition in the registry at all.
 *
 * Which competitions appear, and what each one claims, now comes from
 * public.competitions. The flags stay local because they're presentational
 * and a country's flag doesn't go stale — only the status does, and that is
 * exactly the part now derived from data.
 *
 * Rendered server-side and passed into SiteTicker as a prop (the slots
 * pattern), so it can await here without forcing the client boundary up.
 */

// Deep indigo → violet wash so the white chips stay legible (the WC ticker
// uses the United-2026 palette; leagues get their own hue to feel distinct).
const LEAGUES_TICKER_GRADIENT =
  "linear-gradient(90deg, #2B2A6B 0%, #4A3A7A 45%, #6D3A6B 75%, #2B2A6B 100%)";

/**
 * Flag swatch per competition code. Presentational only — a competition with
 * no entry simply renders without one rather than being dropped, so adding a
 * league to the registry can never silently remove it from the ticker.
 */
const FLAGS: Record<string, React.ReactNode> = {
  EPL: (
    <svg width="22" height="15" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
      <rect width="24" height="16" fill="#FFFFFF" />
      <rect x="10" width="4" height="16" fill="#CE1124" />
      <rect y="6" width="24" height="4" fill="#CE1124" />
    </svg>
  ),
  LALIGA: (
    <svg width="22" height="15" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
      <rect width="24" height="4" fill="#AA151B" />
      <rect y="4" width="24" height="8" fill="#F1BF00" />
      <rect y="12" width="24" height="4" fill="#AA151B" />
    </svg>
  ),
  BUNDESLIGA: (
    <svg width="22" height="15" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
      <rect width="24" height="5.33" fill="#000000" />
      <rect y="5.33" width="24" height="5.33" fill="#DD0000" />
      <rect y="10.67" width="24" height="5.33" fill="#FFCC00" />
    </svg>
  ),
  SERIEA: (
    <svg width="22" height="15" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
      <rect width="8" height="16" fill="#009246" />
      <rect x="8" width="8" height="16" fill="#FFFFFF" />
      <rect x="16" width="8" height="16" fill="#CE2B37" />
    </svg>
  ),
  LIGUE1: (
    <svg width="22" height="15" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
      <rect width="8" height="16" fill="#002395" />
      <rect x="8" width="8" height="16" fill="#FFFFFF" />
      <rect x="16" width="8" height="16" fill="#ED2939" />
    </svg>
  ),
  UCL: (
    <svg width="22" height="15" viewBox="0 0 24 16" className="shrink-0">
      <rect width="24" height="16" rx="2" fill="#FBBF24" fillOpacity="0.18" />
      <path
        d="M8 4h8v2c0 2.5-1.8 4.5-4 4.5S8 8.5 8 6V4z"
        fill="none"
        stroke="#FBBF24"
        strokeWidth="1"
        strokeOpacity="0.7"
      />
    </svg>
  ),
};

function statusFor(c: Competition): string {
  if (!c.has_data) return "Soon";
  return c.current_season_label ?? "Live";
}

function LeagueCell({ competition: c }: { competition: Competition }) {
  return (
    <span className="flex items-center gap-2 rounded-md px-3">
      {FLAGS[c.code] ?? null}
      <span className="text-[12px] font-semibold text-text-primary/85">
        {c.name}
      </span>
      <span className="font-mono text-[11px] uppercase tracking-wide text-text-primary/45">
        {statusFor(c)}
      </span>
    </span>
  );
}

export async function LeaguesTicker() {
  const competitions = await getCompetitions();

  // Only competitions with data. The bar used to carry every registry entry,
  // the un-ingested ones reading "SOON" — but those leagues are no longer
  // offered anywhere in the product, and the most prominent slot on the page
  // is the wrong place to advertise coverage a visitor can't reach.
  //
  // Nothing to announce — render the bar empty rather than inventing filler,
  // so a failed lookup degrades to quiet.
  const chips = competitions.filter((c) => c.has_data);

  // Not self-sticky — see components/layout/header.tsx: the shared wrapper
  // in app/layout.tsx owns stickiness for the ticker+header pair.
  return (
    <div className="relative z-[60] h-[var(--spacing-wc-ticker)] overflow-hidden border-b border-bg-elevated">
      {/* Static league-wash gradient background */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{ background: LEAGUES_TICKER_GRADIENT }}
      />
      {/* Dark overlay so the white chips stay legible */}
      <div aria-hidden className="absolute inset-0 pointer-events-none bg-black/45" />

      {/* Lead label pinned to the left, height = the bar */}
      <div className="absolute left-0 top-0 bottom-0 z-20 flex items-center pl-3 pr-3 pointer-events-none">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[2px] text-text-primary/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
          Leagues
        </span>
      </div>

      <div
        className="relative z-10 flex h-full items-center pl-28"
        style={{
          maskImage:
            "linear-gradient(to right, transparent, black 10%, black 96%, transparent)",
          WebkitMaskImage:
            "linear-gradient(to right, transparent, black 10%, black 96%, transparent)",
        }}
      >
        <InfiniteSlider gap={32} speed={32} speedOnHover={10} className="w-full">
          {chips.map((c) => (
            <LeagueCell key={c.code} competition={c} />
          ))}
        </InfiniteSlider>
      </div>
    </div>
  );
}
