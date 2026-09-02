import Link from "next/link";
import { InfiniteSlider } from "@/components/motion-primitives/infinite-slider";
import { KickoffTime } from "@/components/wc/kickoff-time";
import { getCompetitions } from "@/lib/queries/competitions";
import { getUpcomingFixtures } from "@/lib/queries/landing";
import type { MatchWithTeams } from "@/types/team";

/**
 * Leagues marquee — the `/leagues/*` counterpart to the WC fixtures ticker
 * (WcFixturesTicker). Same chrome (fixed-height bar, blur + border, gradient
 * bg + dark overlay, InfiniteSlider underneath) so the two read as one ticker
 * slot that swaps by route (see SiteTicker) — stickiness itself is owned by
 * the shared wrapper in app/layout.tsx, not this component.
 *
 * IT SHOWS FIXTURES NOW, NOT LEAGUE NAMES.
 *
 * The bar used to scroll the competition list: "Premier League 2026/27 · La
 * Liga 2026/27", repeating. That is the most prominent strip on the page and
 * it spent it telling you which two leagues the site covers — something the
 * page announces again in its own filter about 200px below, and which does
 * not change from one visit to the next. A ticker earns its motion by
 * carrying something that moves.
 *
 * Upcoming fixtures move. Both live competitions are merged into one stream
 * ordered by kickoff, so the next match across the whole site leads, whichever
 * league it belongs to.
 *
 * Club badges carry the identity rather than a league crest per cell — the
 * club names already imply the competition, and a second crest on every cell
 * doubles the artwork in a 28px-tall bar.
 */

// Deep indigo → violet wash so the white chips stay legible (the WC ticker
// uses the United-2026 palette; leagues get their own hue to feel distinct).
const LEAGUES_TICKER_GRADIENT =
  "linear-gradient(90deg, #2B2A6B 0%, #4A3A7A 45%, #6D3A6B 75%, #2B2A6B 100%)";

/** How many fixtures the merged stream carries before it repeats. */
const FIXTURE_COUNT = 12;

/** Per-competition fetch depth — enough that one league can't crowd the other
 *  out of the merged list on a weekend when only it is playing. */
const PER_COMPETITION = 8;

function matchHref(m: MatchWithTeams): string {
  const home = m.home_team.toLowerCase().replace(/\s+/g, "-");
  const away = m.away_team.toLowerCase().replace(/\s+/g, "-");
  return `/match/${home}-vs-${away}-${m.match_date}`;
}

/** Badge, or a colour dot when a club has no artwork — never an empty gap,
 *  so the cells stay the same width and the marquee doesn't judder. */
function ClubBadge({ url, colour }: { url: string | null; colour: string | null }) {
  if (url) {
    return (
      <img
        src={url}
        alt=""
        aria-hidden
        className="h-[18px] w-[18px] shrink-0 object-contain"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="h-[14px] w-[14px] shrink-0 rounded-full"
      style={{ background: colour ?? "rgba(255,255,255,0.25)" }}
    />
  );
}

function FixtureCell({ m }: { m: MatchWithTeams }) {
  return (
    <Link
      href={matchHref(m)}
      className="group flex items-center gap-2 rounded-md px-3 transition-colors hover:bg-text-primary/[0.06]"
      aria-label={`${m.home_team} versus ${m.away_team}`}
    >
      <span className="flex items-center gap-1.5">
        <ClubBadge url={m.home_badge} colour={m.home_colour} />
        <span className="text-[12px] font-semibold text-text-primary/80 whitespace-nowrap transition-colors group-hover:text-text-primary">
          {m.home_team}
        </span>
      </span>

      <span className="font-mono text-[10px] uppercase text-text-primary/30">vs</span>

      <span className="flex items-center gap-1.5">
        <span className="text-[12px] font-semibold text-text-primary/80 whitespace-nowrap transition-colors group-hover:text-text-primary">
          {m.away_team}
        </span>
        <ClubBadge url={m.away_badge} colour={m.away_colour} />
      </span>

      {/* Kickoff renders client-side in the viewer's timezone — a build-time
          server render would bake the build machine's zone into the HTML. */}
      {m.kickoff_utc && (
        <>
          <span aria-hidden className="h-3 w-px bg-text-primary/10" />
          <KickoffTime
            iso={m.kickoff_utc}
            compact
            className="font-mono text-[11px] text-text-primary/45 whitespace-nowrap"
          />
        </>
      )}
    </Link>
  );
}

export async function LeaguesTicker() {
  const competitions = await getCompetitions();

  // Only competitions we actually hold data for. A league with no fixtures
  // ingested would otherwise contribute nothing but a wasted round trip.
  const live = competitions.filter((c) => c.has_data);

  // One request per competition, all in flight together. Both are "use cache"
  // reads that the hub calls again lower down, so on a warm cache this costs
  // nothing beyond the first render.
  const perLeague = await Promise.all(
    live.map((c) => getUpcomingFixtures(PER_COMPETITION, c.code)),
  );

  // Merge into one chronological stream so the next kickoff anywhere on the
  // site leads, rather than all of one league then all of the other.
  // Fixtures with no recorded kickoff sort last on date alone rather than
  // being dropped — the cell just omits the time.
  const fixtures = perLeague
    .flat()
    .sort((a, b) => {
      const at = a.kickoff_utc ?? `${a.match_date}T23:59:59Z`;
      const bt = b.kickoff_utc ?? `${b.match_date}T23:59:59Z`;
      return at.localeCompare(bt);
    })
    .slice(0, FIXTURE_COUNT);

  // Nothing scheduled — render the bar empty rather than inventing filler, so
  // a failed lookup or an off-season degrades to quiet.
  // Not self-sticky — see components/layout/header.tsx: the shared wrapper in
  // app/layout.tsx owns stickiness for the ticker+header pair.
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
          Fixtures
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
          {fixtures.map((m) => (
            <FixtureCell key={m.lens_match_id} m={m} />
          ))}
        </InfiniteSlider>
      </div>
    </div>
  );
}
