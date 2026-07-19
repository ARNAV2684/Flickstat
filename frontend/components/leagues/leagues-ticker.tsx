import { InfiniteSlider } from "@/components/motion-primitives/infinite-slider";

/**
 * Leagues marquee — the `/leagues/*` counterpart to the WC fixtures ticker
 * (WcFixturesTicker). Same chrome (fixed-height bar, blur + border, gradient
 * bg + dark overlay, InfiniteSlider underneath) so the two read as one
 * ticker slot that swaps by route (see SiteTicker) — stickiness itself is
 * owned by the shared wrapper in app/layout.tsx, not this component. Pure
 * static content — teases the leagues FlickStat is expanding to next, beyond
 * the live Premier League coverage.
 */

// Deep indigo → violet wash so the white chips stay legible (the WC ticker
// uses the United-2026 palette; leagues get their own hue to feel distinct).
const LEAGUES_TICKER_GRADIENT =
  "linear-gradient(90deg, #2B2A6B 0%, #4A3A7A 45%, #6D3A6B 75%, #2B2A6B 100%)";

type LeagueChip = {
  name: string;
  status: string;
  flag: React.ReactNode;
};

// Flag swatches mirror app/leagues/page.tsx (the "Coming Soon" cards).
const LEAGUES: LeagueChip[] = [
  {
    name: "La Liga",
    status: "Coming soon",
    flag: (
      <svg width="22" height="15" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
        <rect width="24" height="4" fill="#AA151B" />
        <rect y="4" width="24" height="8" fill="#F1BF00" />
        <rect y="12" width="24" height="4" fill="#AA151B" />
      </svg>
    ),
  },
  {
    name: "Bundesliga",
    status: "Coming soon",
    flag: (
      <svg width="22" height="15" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
        <rect width="24" height="5.33" fill="#000000" />
        <rect y="5.33" width="24" height="5.33" fill="#DD0000" />
        <rect y="10.67" width="24" height="5.33" fill="#FFCC00" />
      </svg>
    ),
  },
  {
    name: "Serie A",
    status: "Coming soon",
    flag: (
      <svg width="22" height="15" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
        <rect width="8" height="16" fill="#009246" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#CE2B37" />
      </svg>
    ),
  },
  {
    name: "Ligue 1",
    status: "Coming soon",
    flag: (
      <svg width="22" height="15" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
        <rect width="8" height="16" fill="#002395" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#ED2939" />
      </svg>
    ),
  },
  {
    name: "European nights",
    status: "Researching",
    flag: (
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
  },
];

function LeagueCell({ chip }: { chip: LeagueChip }) {
  return (
    <span className="flex items-center gap-2 rounded-md px-3">
      {chip.flag}
      <span className="text-[12px] font-semibold text-text-primary/85">{chip.name}</span>
      <span className="font-mono text-[10px] uppercase tracking-wide text-text-primary/45">
        {chip.status}
      </span>
    </span>
  );
}

export function LeaguesTicker() {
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
          Expanding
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
          {LEAGUES.map((chip) => (
            <LeagueCell key={chip.name} chip={chip} />
          ))}
        </InfiniteSlider>
      </div>
    </div>
  );
}
