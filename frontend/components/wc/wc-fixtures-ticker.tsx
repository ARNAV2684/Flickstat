import Image from "next/image";
import Link from "next/link";
import { InfiniteSlider } from "@/components/motion-primitives/infinite-slider";
import { KickoffTime } from "./kickoff-time";
import { wcMatchHref, WC_THEME } from "@/lib/constants/wc";
import { getWcGroupsWithStandings } from "@/lib/queries/wc/groups";
import { getWcUpcomingFixtures } from "@/lib/queries/wc/landing";
import { resolveFixtureTeams } from "@/lib/wc/bracket/tournament";
import type { WcFixtureRow } from "@/types/wc";
import wcColors from "@/color";

// Same static brand-colour gradient as the site chrome this replaces (United
// 2026 bid palette: torch-red -> neutral-green -> hermes-blue), rendered as a
// subtle low-opacity wash over the same warm base as the header.
const RED = wcColors["world-cup-torch-red"];
const GREEN = wcColors["world-cup-neutral-green"];
const BLUE = wcColors["world-cup-hermes"];
const WC_TICKER_GRADIENT = `linear-gradient(90deg, ${RED}24 0%, ${GREEN}1f 38%, ${BLUE}26 72%, ${RED}24 100%)`;

/**
 * Site-wide World Cup fixtures ticker — a full-width marquee pinned above the
 * header that scrolls upcoming matches (badge + FIFA code + kickoff date/time
 * per cell). Replaces the old groups marquee (wc-groups-ticker.tsx): once
 * kickoff lands, "which group is X in" matters far less than "what's on next"
 * — that's still one click away on the group pages / hub.
 *
 * Async server component — pulls get_wc_upcoming_fixtures (already cached,
 * cacheTag "wc"/"wc-landing", same query the hub uses) + resolves knockout
 * slot labels ("Winner Group A") to real teams once decided, same as the hub.
 * Fixtures still on an unresolved slot label are dropped from the ticker
 * (no badge/code to show yet) rather than shown as raw slot-label text, so
 * every cell stays a clean, uniform badge+code+time shape.
 *
 * Each cell links through to its match page. Sits on the same warm base as
 * the header with a matching blur + border so it reads as one chrome stack;
 * left/right fade masks let cells melt at the edges. The shared sticky
 * wrapper in app/layout.tsx (not a hardcoded header offset) keeps the header
 * sitting right below this — so returning null here (no upcoming fixtures,
 * e.g. once the tournament's over) collapses cleanly instead of leaving a
 * dead gap where the header used to assume this always rendered.
 */

function TeamBadge({ url, colour }: { url: string | null; colour: string | null }) {
  return url ? (
    <Image src={url} alt="" width={20} height={20} className="h-5 w-5 shrink-0 object-contain" />
  ) : (
    <span
      className="h-5 w-5 shrink-0 rounded-full"
      style={{ background: colour ?? WC_THEME.neutralAccent }}
    />
  );
}

function MatchCell({ m }: { m: WcFixtureRow }) {
  return (
    <Link
      href={wcMatchHref(m.match_no)}
      className="group flex items-center gap-2 rounded-md px-3 transition-colors hover:bg-text-primary/[0.04]"
      aria-label={`${m.home_country} vs ${m.away_country}`}
    >
      <span className="flex items-center gap-1.5">
        <TeamBadge url={m.home_badge} colour={m.home_colour} />
        <span className="font-mono text-[12px] font-semibold uppercase tracking-wide text-text-primary/70 transition-colors group-hover:text-text-primary/90">
          {m.home_fifa ?? m.home_country}
        </span>
      </span>
      <span className="font-mono text-[10px] uppercase text-text-primary/30">vs</span>
      <span className="flex items-center gap-1.5">
        <span className="font-mono text-[12px] font-semibold uppercase tracking-wide text-text-primary/70 transition-colors group-hover:text-text-primary/90">
          {m.away_fifa ?? m.away_country}
        </span>
        <TeamBadge url={m.away_badge} colour={m.away_colour} />
      </span>
      <span aria-hidden className="h-3 w-px bg-text-primary/10" />
      <KickoffTime
        iso={m.kickoff_utc}
        compact
        className="font-mono text-[11px] text-text-primary/45 whitespace-nowrap"
      />
    </Link>
  );
}

export async function WcFixturesTicker() {
  const [groups, rawFixtures] = await Promise.all([
    getWcGroupsWithStandings(),
    getWcUpcomingFixtures(20),
  ]);
  const fixtures = resolveFixtureTeams(rawFixtures, groups).filter(
    (m) => m.home_country && m.away_country,
  );

  if (fixtures.length === 0) return null;

  // Not self-sticky — see components/layout/header.tsx: the shared wrapper
  // in app/layout.tsx owns stickiness for the ticker+header pair.
  return (
    <div className="relative z-[60] h-[var(--spacing-wc-ticker)] overflow-hidden border-b border-bg-elevated bg-bg-primary dark:bg-greys-900">
      {/* Subtle WC brand-colour wash over the warm base — themed with the
          rest of the chrome (this ticker is meant to read as part of the
          header stack, not a fixed dark bar). */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{ background: WC_TICKER_GRADIENT }}
      />

      {/* FIFA World Cup 2026 emblem pinned to the left, height = the bar */}
      <div className="absolute left-0 top-0 bottom-0 z-20 flex items-center pl-2.5 pointer-events-none">
        <img
          src="/2026_FIFA_World_Cup.svg"
          alt="FIFA World Cup 2026"
          className="h-full w-auto py-1.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]"
        />
      </div>

      <div
        className="relative z-10 flex h-full items-center pl-12"
        style={{
          maskImage:
            "linear-gradient(to right, transparent, black 8%, black 96%, transparent)",
          WebkitMaskImage:
            "linear-gradient(to right, transparent, black 8%, black 96%, transparent)",
        }}
      >
        <InfiniteSlider gap={28} speed={32} speedOnHover={10} className="w-full">
          {fixtures.map((m) => (
            <MatchCell key={m.match_no} m={m} />
          ))}
        </InfiniteSlider>
      </div>
    </div>
  );
}
