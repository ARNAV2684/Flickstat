import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import {
  getPlayerBySlug,
  getPlayerRadar,
  getPlayerEventStats,
  getPlayerLongBallStats,
  getPlayerTouchEvents,
  getGoalkeeperMatchStats,
  getPlayerAppearanceStats,
  getPlayerShots,
} from "@/lib/queries/player";
import { calculateDerivedStats } from "@/lib/utils/stats";
import { getTopScorers } from "@/lib/queries/landing";
import { getLeagueStandings } from "@/lib/queries/team";
import { classifyPosition } from "@/lib/utils/position";
import { resolveCompareColours } from "@/lib/utils/compare-colours";
import { CompareHeader } from "@/components/compare/compare-header";
import { CompareGeneral } from "@/components/compare/compare-general";
import { CompareRadar } from "@/components/compare/compare-radar";
import { CompareHeatmap } from "@/components/compare/compare-heatmap";
import { CompareStatTable } from "@/components/compare/compare-stat-table";
import { CompareShotMap } from "@/components/compare/compare-shot-map";
import { KeyStatsStrip } from "@/components/player/key-stats-strip";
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

  // Bucket-level position guard removed to allow any-to-any comparison.
  // We default to Player A's position category for the stat groups
  // (radar metrics, table rows) so the comparison has a stable baseline.
  const posA = classifyPosition(profileA.positions_ws, profileA.position);
  const posB = classifyPosition(profileB.positions_ws, profileB.position);
  const positionCat = posA;
  const isGK = positionCat === "Goalkeeper";

  // GK ↔ outfield comparisons are conceptually broken: the stat-table
  // sections don't fit (one side gets all-zero rows) and the radar's
  // metric set doesn't overlap (a forward has 0 saves / 0 sweepers,
  // a GK has 0 goals / 0 shots — either way the polygon collapses).
  // Suppress both surfaces in this case and show each player's
  // KeyStatsStrip instead.
  //
  // For Forward ↔ Defender (and any outfield-vs-outfield mismatch),
  // we keep both surfaces. Stat-table OUTFIELD_SECTIONS apply to all
  // outfield positions, and the radar — while computed against
  // Player A's position peers — still reads as "how do these two
  // shape up against {posA} peers", which is unusual but informative
  // rather than broken. A clarifying caption above the radar makes
  // that explicit (see render block).
  const isGKvsOutfield =
    (posA === "Goalkeeper") !== (posB === "Goalkeeper");
  const isCrossOutfield = posA !== posB && !isGKvsOutfield;

  // Parallel fetch — every per-player query runs concurrently. GK match
  // stats only fetched for goalkeepers; outfielders pass null through.
  const [
    radarA,
    radarB,
    eventsA,
    eventsB,
    longBallsA,
    longBallsB,
    touchEventsA,
    touchEventsB,
    gkStatsA,
    gkStatsB,
    appearanceA,
    appearanceB,
    shotsA,
    shotsB,
    _standings,
  ] = await Promise.all([
    getPlayerRadar(profileA.lens_player_id),
    getPlayerRadar(profileB.lens_player_id),
    getPlayerEventStats(profileA.lens_player_id),
    getPlayerEventStats(profileB.lens_player_id),
    getPlayerLongBallStats(profileA.lens_player_id),
    getPlayerLongBallStats(profileB.lens_player_id),
    getPlayerTouchEvents(profileA.lens_player_id),
    getPlayerTouchEvents(profileB.lens_player_id),
    isGK
      ? getGoalkeeperMatchStats(profileA.lens_player_id)
      : Promise.resolve(null),
    isGK
      ? getGoalkeeperMatchStats(profileB.lens_player_id)
      : Promise.resolve(null),
    getPlayerAppearanceStats(profileA.lens_player_id),
    getPlayerAppearanceStats(profileB.lens_player_id),
    profileA.player_id_us ? getPlayerShots(profileA.player_id_us) : Promise.resolve([]),
    profileB.player_id_us ? getPlayerShots(profileB.player_id_us) : Promise.resolve([]),
    getLeagueStandings(),
  ]);

  // Derived stats need the shots array — used for headed-shot count,
  // penalties, free-kick goals, xG-per-shot, conversion rate.
  const derivedA = calculateDerivedStats(profileA, shotsA);
  const derivedB = calculateDerivedStats(profileB, shotsB);

  const standings = _standings || [];

  // Resolve the two display colours up front — Player A keeps their
  // team primary, Player B falls back to their secondary (or a
  // neutral amber) if the primaries clash visually. Same colours
  // flow into the radar polygons AND the dominant-value highlight
  // in the stat table, so the two views stay in sync.
  const { cA, cB } = resolveCompareColours(
    profileA.colour_primary,
    profileB.colour_primary,
    profileB.colour_secondary,
  );

  // Radar gating. mv_player_radar excludes players with fewer than
  // ~900 mins (~10 full matches) to keep position-peer percentile
  // baselines stable. Below the threshold, a player's radar row either
  // isn't in the view at all OR returns mostly-zero percentiles —
  // either way the polygon collapses near the centre and reads as
  // "this player is bad at everything," which is misleading rather
  // than informative. Better to hide the radar entirely and let the
  // stat table (raw counters + per-90, unaffected by the threshold)
  // carry the comparison.
  const RADAR_MIN_MINUTES = 900;
  const aMinutes = profileA.minutes_us ?? 0;
  const bMinutes = profileB.minutes_us ?? 0;
  const showRadar =
    !!radarA &&
    !!radarB &&
    aMinutes >= RADAR_MIN_MINUTES &&
    bMinutes >= RADAR_MIN_MINUTES &&
    !isGKvsOutfield;
  // Names of any players who fall below the threshold — surfaced in
  // the placeholder so users know exactly why the radar is missing.
  const lowMinutesPlayers: { name: string; mins: number }[] = [];
  if (aMinutes < RADAR_MIN_MINUTES) lowMinutesPlayers.push({ name: profileA.name, mins: aMinutes });
  if (bMinutes < RADAR_MIN_MINUTES) lowMinutesPlayers.push({ name: profileB.name, mins: bMinutes });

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

        {/* Header chips are not Shareable — they're page chrome that
            identifies the two players. Each viz below is wrapped in
            its own Shareable so users can export the radar and the
            stat table independently. Both use the iOS-safe
            data-URI + off-screen-clone pipeline from PR #32. */}
        <div className="space-y-5">
          <CompareHeader playerA={profileA} playerB={profileB} />

          <CompareGeneral
            playerA={profileA}
            playerB={profileB}
          />

          {showRadar ? (
            <div className="space-y-2">
              {/* Cross-outfield caption — both polygons are computed on
                  Player A's position-peer baseline, so reading them as
                  "ranked vs {posA} peers" makes the chart honest about
                  what it shows. Skipped for same-position pairings. */}
              {isCrossOutfield && (
                <p className="text-[11px] text-white/45 leading-relaxed">
                  Both polygons ranked vs{" "}
                  <span className="text-white/70 font-semibold">{posA}s</span>{" "}
                  — {profileB.name}&apos;s shape reflects how a{" "}
                  <span className="text-white/70 font-semibold">{posB}</span>{" "}
                  compares to {posA.toLowerCase()} peers.
                </p>
              )}
              <Shareable
                filename={`flickstat-compare-radar-${slugA}-vs-${slugB}`}
                shareTitle={`${profileA.name} vs ${profileB.name} — Comparison Radar`}
                bgColor="#0a0a0a"
                exportContext={exportContext}
              >
                <CompareRadar
                  radarA={radarA!}
                  radarB={radarB!}
                  nameA={profileA.name}
                  nameB={profileB.name}
                  colourA={cA}
                  colourB={cB}
                  positionCategory={positionCat}
                />
              </Shareable>
            </div>
          ) : (
            <div>
              <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
                Comparison Radar
              </h2>
              <div className="rounded-[var(--radius-card)] border border-amber-500/15 bg-amber-500/[0.03] p-4 flex items-start gap-3">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-amber-400/70 shrink-0 mt-0.5"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <div className="text-[12px] leading-relaxed text-white/65">
                  {isGKvsOutfield ? (
                    <p>
                      Radar comparison hidden — a goalkeeper&apos;s
                      metrics (saves, sweeper actions, distribution)
                      don&apos;t overlap meaningfully with an outfield
                      player&apos;s (goals, take-ons, tackles).{" "}
                      <span className="text-white/85 font-semibold">
                        {profileA.name}
                      </span>{" "}
                      is a{" "}
                      <span className="text-white/85 font-semibold">
                        {posA}
                      </span>
                      , {profileB.name} is a{" "}
                      <span className="text-white/85 font-semibold">
                        {posB}
                      </span>
                      .
                    </p>
                  ) : (
                    <>
                      <p>
                        Radar comparison hidden — needs at least{" "}
                        <span className="text-white/85 font-semibold">
                          {RADAR_MIN_MINUTES} mins
                        </span>{" "}
                        played from each player for stable percentile rankings.{" "}
                        {lowMinutesPlayers.map((p, i) => (
                          <span key={p.name}>
                            {i > 0 && " and "}
                            <span className="text-white/85 font-semibold">
                              {p.name}
                            </span>{" "}
                            has{" "}
                            <span className="text-amber-400/85 font-mono tabular-nums">
                              {p.mins} mins
                            </span>
                          </span>
                        ))}
                        .
                      </p>
                      <p className="mt-1 text-white/40">
                        Stat-by-stat comparison below uses raw season totals
                        and per-90 rates — unaffected by the threshold.
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          <CompareHeatmap
            playerA={profileA}
            playerB={profileB}
            eventsA={touchEventsA}
            eventsB={touchEventsB}
            standings={standings}
          />

          {/* Shot map comparison — placed between heatmap and stat table.
              Same GK-vs-outfield suppression as the stat table. */}
          {!isGKvsOutfield && (shotsA.length > 0 || shotsB.length > 0) && (
            <Shareable
              filename={`flickstat-compare-shotmap-${slugA}-vs-${slugB}`}
              shareTitle={`${profileA.name} vs ${profileB.name} — Shot Map Comparison`}
              bgColor="#0a0a0a"
              exportContext={exportContext}
            >
              <CompareShotMap
                playerA={profileA}
                playerB={profileB}
                shotsA={shotsA}
                shotsB={shotsB}
                colourA={cA}
                colourB={cB}
                standings={standings}
              />
            </Shareable>
          )}

          {isGKvsOutfield ? (
            <div className="space-y-6">
              {/* Inline notice — explain why the stat table is suppressed.
                  Same amber-card grammar as the radar placeholder above so
                  the page reads consistently. */}
              <div className="rounded-[var(--radius-card)] border border-amber-500/15 bg-amber-500/[0.03] p-4 flex items-start gap-3">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-amber-400/70 shrink-0 mt-0.5"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <p className="text-[12px] leading-relaxed text-white/65">
                  Stat-by-stat comparison hidden — a goalkeeper&apos;s
                  numbers (saves, sweeper actions, distribution) don&apos;t
                  meaningfully line up against an outfield player&apos;s
                  (goals, take-ons, tackles). Each player&apos;s key
                  numbers are shown below, and you can open either
                  profile for the full breakdown.
                </p>
              </div>

              {/* Each player's KeyStatsStrip — same component the profile
                  page uses, so a GK shows GK key numbers and a forward
                  shows forward key numbers. Headings carry the player's
                  name so the two strips read as labelled pairs. */}
              <KeyStatsStrip
                player={profileA}
                positionCategory={posA}
                eventStats={eventsA}
                teamColour={profileA.colour_primary}
                title={`${profileA.name} — Key Numbers`}
              />
              <KeyStatsStrip
                player={profileB}
                positionCategory={posB}
                eventStats={eventsB}
                teamColour={profileB.colour_primary}
                title={`${profileB.name} — Key Numbers`}
              />
            </div>
          ) : (
            <Shareable
              filename={`flickstat-compare-stats-${slugA}-vs-${slugB}`}
              shareTitle={`${profileA.name} vs ${profileB.name} — Stat Comparison`}
              bgColor="#0a0a0a"
              exportContext={exportContext}
            >
              <CompareStatTable
                playerA={{
                  profile: profileA,
                  events: eventsA,
                  longBalls: longBallsA,
                  gkStats: gkStatsA,
                  appearanceStats: appearanceA,
                  derived: derivedA,
                }}
                playerB={{
                  profile: profileB,
                  events: eventsB,
                  longBalls: longBallsB,
                  gkStats: gkStatsB,
                  appearanceStats: appearanceB,
                  derived: derivedB,
                }}
                positionCategory={positionCat}
                nameA={profileA.name}
                nameB={profileB.name}
                colourA={cA}
                colourB={cB}
              />
            </Shareable>
          )}
        </div>
      </div>
    </div>
  );
}
