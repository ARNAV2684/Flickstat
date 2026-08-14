import Link from "next/link";

/**
 * Leagues — Coming Soon page.
 * Six cards showing future league support + cross-league features.
 * Each card uses its nation's flag colours as accent.
 */

const LEAGUES = [
  {
    title: "La Liga 2025/26",
    status: "Coming Q3 2026",
    accent: ["#AA151B", "#F1BF00"],
    flag: (
      <svg width="24" height="16" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
        <rect width="24" height="4" fill="#AA151B" />
        <rect y="4" width="24" height="8" fill="#F1BF00" />
        <rect y="12" width="24" height="4" fill="#AA151B" />
      </svg>
    ),
  },
  {
    title: "Bundesliga 2025/26",
    status: "Coming Q3 2026",
    accent: ["#FFCC00", "#DD0000", "#000000"],
    flag: (
      <svg width="24" height="16" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
        <rect width="24" height="5.33" fill="#000000" />
        <rect y="5.33" width="24" height="5.33" fill="#DD0000" />
        <rect y="10.67" width="24" height="5.33" fill="#FFCC00" />
      </svg>
    ),
  },
  {
    title: "Ligue 1 2025/26",
    status: "Coming Q4 2026",
    accent: ["#ED2939", "#FFFFFF", "#002395"],
    flag: (
      <svg width="24" height="16" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
        <rect width="8" height="16" fill="#002395" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#ED2939" />
      </svg>
    ),
  },
  {
    title: "Serie A 2025/26",
    status: "Coming Q4 2026",
    accent: ["#009246", "#FFFFFF", "#CE2B37"],
    flag: (
      <svg width="24" height="16" viewBox="0 0 24 16" className="rounded-[2px] shrink-0">
        <rect width="8" height="16" fill="#009246" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#CE2B37" />
      </svg>
    ),
  },
  {
    title: "Cross-League Comparison",
    status: "In design",
    accent: ["#818CF8", "#A78BFA"],
    flag: (
      <svg width="24" height="16" viewBox="0 0 24 16" className="shrink-0">
        <rect width="24" height="16" rx="2" fill="#818CF8" fillOpacity="0.15" />
        <line x1="12" y1="2" x2="12" y2="14" stroke="#818CF8" strokeWidth="1.5" strokeOpacity="0.5" />
        <circle cx="7" cy="8" r="3" fill="none" stroke="#A78BFA" strokeWidth="1.2" strokeOpacity="0.6" />
        <circle cx="17" cy="8" r="3" fill="none" stroke="#818CF8" strokeWidth="1.2" strokeOpacity="0.6" />
      </svg>
    ),
  },
  {
    title: "European Competitions",
    status: "Researching",
    accent: ["#FBBF24", "#F59E0B"],
    flag: (
      <svg width="24" height="16" viewBox="0 0 24 16" className="shrink-0">
        <rect width="24" height="16" rx="2" fill="#FBBF24" fillOpacity="0.1" />
        {/* Minimal trophy outline */}
        <path
          d="M8 4h8v2c0 2.5-1.8 4.5-4 4.5S8 8.5 8 6V4z"
          fill="none"
          stroke="#FBBF24"
          strokeWidth="1"
          strokeOpacity="0.45"
        />
        <line x1="12" y1="10.5" x2="12" y2="12.5" stroke="#FBBF24" strokeWidth="1" strokeOpacity="0.35" />
        <line x1="9.5" y1="12.5" x2="14.5" y2="12.5" stroke="#FBBF24" strokeWidth="1" strokeOpacity="0.35" />
      </svg>
    ),
  },
];

export default function LeaguesPage() {
  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-3xl mx-auto px-4 md:px-8 py-5">
      {/* Header */}
      <div className="text-center mb-6">
        <h1 className="text-[18px] font-black tracking-tight text-text-primary/90 mb-0.5">
          Leagues
        </h1>
        <p className="text-[11px] text-text-primary/25 font-medium">
          More leagues and features on the way.
        </p>
      </div>

      {/* Current league badge */}
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.025] px-4 py-4 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500/20 to-purple-600/10 flex items-center justify-center shrink-0">
            <span className="text-[14px]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-purple-400/70">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6v6l4 2" />
              </svg>
            </span>
          </div>
          <div>
            <p className="text-[13px] font-bold text-text-primary/80">Premier League 2025/26</p>
            <p className="text-[10px] text-text-primary/30 mt-0.5">Live now · Full coverage</p>
          </div>
          <Link
            href="/leagues/premier-league"
            className="ml-auto text-[10px] font-semibold text-text-primary/30 hover:text-text-primary/50 transition-colors px-2.5 py-1.5 rounded-lg border border-text-primary/[0.06]"
          >
            View
          </Link>
        </div>
      </div>

      {/* Coming soon cards */}
      <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-text-primary/[0.13] mb-3">
        Coming Soon
      </p>

      <div className="space-y-2.5">
        {LEAGUES.map((league) => (
          <LeagueCard key={league.title} league={league} />
        ))}
      </div>

    </div>
  );
}

function LeagueCard({
  league,
}: {
  league: (typeof LEAGUES)[number];
}) {
  const primaryAccent = league.accent[0];

  return (
    <div
      className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] px-4 py-3.5 transition-colors"
      style={{ borderLeft: `3px solid ${primaryAccent}30` }}
    >
      <div className="flex items-center gap-3">
        {league.flag}

        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-bold text-text-primary/70 truncate">
            {league.title}
          </p>
        </div>

        <span
          className="font-mono text-[9px] font-semibold shrink-0 px-2 py-1 rounded-md"
          style={{
            color: `${primaryAccent}99`,
            background: `${primaryAccent}12`,
          }}
        >
          {league.status}
        </span>
      </div>
    </div>
  );
}
