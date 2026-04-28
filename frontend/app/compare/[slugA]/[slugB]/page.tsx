import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import {
  getPlayerBySlug,
  getPlayerRadar,
  getPlayerEventStats,
  getPlayerLongBallStats,
  getGoalkeeperMatchStats,
} from "@/lib/queries/player";
import { getTopScorers } from "@/lib/queries/landing";
import { classifyPosition } from "@/lib/utils/position";
import { CompareHeader } from "@/components/compare/compare-header";
import { CompareRadar } from "@/components/compare/compare-radar";
import { CompareStatTable } from "@/components/compare/compare-stat-table";
import { Shareable } from "@/components/ui/shareable";

/**
 * Compare two players side-by-side.
 *
 * Route: /compare/[slugA]/[slugB]
 *
 * Both slugs must resolve to valid players in the SAME position bucket
 * (Forward / Midfielder / Defender / Goalkeeper). Cross-bucket
 * comparisons trigger notFound() — the page is meaningless when the
 * radar percentiles use different baselines.
 *
 * The route is dynamic (no generateStaticParams) — N×N permutations
 * across ~600 players would be too many to prerender. The PPR shell
 * (header chrome) renders static, the data-driven content streams in
 * once the parallel fetch finishes.
 */

interface PageProps {
  params: Promise<{ slugA: string; slugB: string }>;
}

/**
 * Compare URLs are O(N^2) permutations across ~600 players, far too
 * many to prerender. Returning an empty array opts the route out of
 * static prerender entirely — every request hits the dynamic render
 * path. Per-player query caching keeps follow-up loads fast.
 *
 * Without this, Next 16's cache-components prerender attempts to
 * resolve the layout's usePathname() against an unresolved URL
 * template and aborts with "Uncached data was accessed outside of
 * <Suspense>".
 */
/**
 * Cache Components mode requires generateStaticParams to return at
 * least one variant for build-time validation, even when the route
 * is meant to be fully on-demand (compare URLs are O(N^2) across
 * ~600 players — prerendering them all is impractical).
 *
 * Self-healing pair: pick the current top two PL scorers from the
 * dataset at build time. They're virtually always forwards (same
 * position bucket), so the page's bucket guard passes. Auto-adapts
 * across seasons without manual maintenance — when 26/27 ships and
 * we re-scrape, the new top two scorers become the prerendered pair
 * automatically.
 *
 * Pre-season fallback (`_pre`/`_season`) covers the brief window
 * between season rollover and the first matches when getTopScorers
 * returns < 2 rows. Real users never hit those slugs because the
 * compare button on the player page only links to actual players;
 * the prerendered URL is just there to satisfy Cache Components.
 */
export async function generateStaticParams() {
  const top = await getTopScorers(2);
  const a = top[0]?.normalized_name?.replace(/ /g, "-");
  const b = top[1]?.normalized_name?.replace(/ /g, "-");
  if (!a || !b) {
    return [{ slugA: "_pre", slugB: "_season" }];
  }
  return [{ slugA: a, slugB: b }];
}


export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slugA, slugB } = await params;
  const [a, b] = await Promise.all([
    getPlayerBySlug(slugA),
    getPlayerBySlug(slugB),
  ]);
  if (!a || !b) {
    return { title: "Compare · FlickStat" };
  }
  const title = `${a.name} vs ${b.name} — Premier League 2025/26 | FlickStat`;
  const description = `Side-by-side comparison of ${a.name} (${a.team_name ?? ""}) and ${b.name} (${b.team_name ?? ""}) — radar percentiles, attacking + creation + defensive stats from the 2025/26 Premier League season.`;
  return {
    title,
    description,
    openGraph: { title, description },
  };
}

export default async function ComparePage({ params }: PageProps) {
  const { slugA, slugB } = await params;

  const [profileA, profileB] = await Promise.all([
    getPlayerBySlug(slugA),
    getPlayerBySlug(slugB),
  ]);

  if (!profileA || !profileB) notFound();
  // Same player on both sides — the search modal blocks this in the
  // UI but a hand-typed URL could still try.
  if (profileA.lens_player_id === profileB.lens_player_id) notFound();

  // Bucket-level position guard. The radar uses position-relative
  // percentile baselines, so a Forward vs Goalkeeper comparison
  // produces nonsense (Saka has more goals than van Dijk, sure — that's
  // not interesting). Block at the route level so we don't paint a
  // misleading page.
  const posA = classifyPosition(profileA.positions_ws, profileA.position);
  const posB = classifyPosition(profileB.positions_ws, profileB.position);
  if (posA !== posB) notFound();
  const positionCat = posA;
  const isGK = positionCat === "Goalkeeper";

  // Parallel fetch — every per-player query runs concurrently. GK match
  // stats only fetched for goalkeepers; outfielders pass null through.
  const [
    radarA,
    radarB,
    eventsA,
    eventsB,
    longBallsA,
    longBallsB,
    gkStatsA,
    gkStatsB,
  ] = await Promise.all([
    getPlayerRadar(profileA.lens_player_id),
    getPlayerRadar(profileB.lens_player_id),
    getPlayerEventStats(profileA.lens_player_id),
    getPlayerEventStats(profileB.lens_player_id),
    getPlayerLongBallStats(profileA.lens_player_id),
    getPlayerLongBallStats(profileB.lens_player_id),
    isGK
      ? getGoalkeeperMatchStats(profileA.lens_player_id)
      : Promise.resolve(null),
    isGK
      ? getGoalkeeperMatchStats(profileB.lens_player_id)
      : Promise.resolve(null),
  ]);

  // Export context for the Shareable PNG. Single-line, comma-separated
  // — picks up the same styling as the other Shareable headers.
  const exportContext = (
    <>
      <span>{profileA.name}</span>
      <span>vs</span>
      <span>{profileB.name}</span>
      <span>·</span>
      <span>Premier League 2025/26</span>
    </>
  );

  return (
    <div className="min-h-screen relative">
      <div className="relative max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-4">
        {/* Back link — returns to player A's page since that's where the
            comparison flow originates from */}
        <Link
          href={`/player/${slugA}`}
          className="inline-flex items-center gap-1 text-text-muted text-sm mb-4 hover:text-accent transition-colors"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            className="shrink-0"
          >
            <path
              d="M10 12L6 8L10 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Back to {profileA.name}
        </Link>

        {/* Whole comparison wrapped in Shareable so the user can export
            the entire side-by-side view as a single PNG. iOS-safe via
            the data-URI inlining + off-screen capture pipeline from
            PR #32. */}
        <Shareable
          filename={`flickstat-compare-${slugA}-vs-${slugB}`}
          shareTitle={`${profileA.name} vs ${profileB.name} — FlickStat`}
          bgColor="#0a0a0a"
          exportContext={exportContext}
        >
          <div className="space-y-5">
            <CompareHeader playerA={profileA} playerB={profileB} />

            {radarA && radarB && (
              <CompareRadar
                radarA={radarA}
                radarB={radarB}
                nameA={profileA.name}
                nameB={profileB.name}
                colourA={profileA.colour_primary}
                colourB={profileB.colour_primary}
                positionCategory={positionCat}
              />
            )}

            <CompareStatTable
              playerA={{
                profile: profileA,
                events: eventsA,
                longBalls: longBallsA,
                gkStats: gkStatsA,
              }}
              playerB={{
                profile: profileB,
                events: eventsB,
                longBalls: longBallsB,
                gkStats: gkStatsB,
              }}
              positionCategory={positionCat}
              nameA={profileA.name}
              nameB={profileB.name}
              colourA={profileA.colour_primary}
              colourB={profileB.colour_primary}
            />
          </div>
        </Shareable>
      </div>
    </div>
  );
}
