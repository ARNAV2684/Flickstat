import { Suspense } from "react";
import { notFound } from "next/navigation";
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
  getPlayerSeasons,
  resolvePlayerScope,
  getTeamsForBadges,
} from "@/lib/queries/player";
import type { PlayerSeason, PlayerScope } from "@/lib/queries/player";
import { calculateDerivedStats } from "@/lib/utils/stats";
import { classifyPosition } from "@/lib/utils/position";
import { resolveCompareColours } from "@/lib/utils/compare-colours";
import { CompareBackLink } from "@/components/compare/compare-back-link";
import { CompareHeader } from "@/components/compare/compare-header";
import { CompareGeneral } from "@/components/compare/compare-general";
import { CompareRadar } from "@/components/compare/compare-radar";
import { CompareHeatmap } from "@/components/compare/compare-heatmap";
import {
  CompareFplSection,
  CompareFplSkeleton,
} from "@/components/compare/fpl/compare-fpl-section";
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
 * Cache Components requires generateStaticParams to return ≥1 variant for build-time
 * validation, even though compare URLs are O(N^2) across ~600 players and are meant to be
 * fully on-demand (dynamicParams stays default true → every real pair renders on first
 * request, then caches).
 *
 * Pinned to the always-valid `_pre/_season` stub so the build is deterministic and queries
 * nothing. This is the permanent intended shape — NOT a cold-storage stopgap: even with a
 * live season, seeding from the live top-2 scorers each build would drift the one prebuilt
 * page for no benefit (compare is on-demand by design). The compare button only links real
 * players, so no user ever hits the stub; real pairs render on-demand.
 * See frontend/RENDERING_STRATEGY_PLAN.md (Part A).
 */
export async function generateStaticParams() {
  return [{ slugA: "_pre", slugB: "_season" }];
}


/**
 * Both players' season scopes, plus the display label for each.
 *
 * Shared by generateMetadata and the page body because they resolve scope
 * independently, and the two used to disagree by construction: the page
 * scoped every panel to a resolved competition-season while the tab title
 * said "Premier League 2025/26" no matter what. A La Liga comparison
 * announced the wrong league in the title, the description, and the caption
 * stamped onto exported radar PNGs.
 *
 * The competition NAME comes from the season list rather than a separate
 * competitions lookup, so the label is guaranteed to describe the same row
 * the scope was resolved from. Every read here is "use cache", so the second
 * caller costs nothing.
 */
async function resolveComparisonScope(idA: string, idB: string) {
  const [seasonsA, seasonsB] = await Promise.all([
    getPlayerSeasons(idA),
    getPlayerSeasons(idB),
  ]);

  // Prefer the newest season BOTH have played, so a comparison is like for
  // like. get_player_seasons() returns newest-first, so the first of A's
  // seasons that also appears in B's is the newest shared one.
  const sharedYear = seasonsA.find((a) =>
    seasonsB.some((b) => b.season_start_year === a.season_start_year),
  )?.season_start_year;
  const sharedParam = sharedYear != null ? String(sharedYear) : undefined;
  const scopeA = resolvePlayerScope(seasonsA, sharedParam);
  const scopeB = resolvePlayerScope(seasonsB, sharedParam);

  const rowFor = (rows: PlayerSeason[], scope: PlayerScope | null) =>
    scope
      ? (rows.find(
          (r) =>
            r.season_start_year === scope.seasonStartYear &&
            r.competition_code === scope.competitionCode,
        ) ?? null)
      : null;
  const rowA = rowFor(seasonsA, scopeA);
  const rowB = rowFor(seasonsB, scopeB);

  const label = (r: PlayerSeason | null) =>
    r ? `${r.competition_name} ${r.season_label}` : null;
  const labelA = label(rowA);
  const labelB = label(rowB);

  // One label when both columns show the same competition-season, both when
  // they don't — a cross-league or cross-season pairing has no single answer,
  // and picking one player's would misdescribe the other's half of the page.
  const combinedLabel =
    labelA && labelB
      ? labelA === labelB
        ? labelA
        : `${labelA} · ${labelB}`
      : (labelA ?? labelB);

  const isCrossLeague =
    !!scopeA && !!scopeB && scopeA.competitionCode !== scopeB.competitionCode;

  return {
    seasonsA,
    seasonsB,
    scopeA,
    scopeB,
    // League names for the header chips + radar caption; only meaningful
    // when the two differ, so same-league pairings render no league copy.
    leagueA: isCrossLeague ? (rowA?.competition_name ?? null) : null,
    leagueB: isCrossLeague ? (rowB?.competition_name ?? null) : null,
    combinedLabel,
    isCrossLeague,
  };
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
  const { combinedLabel } = await resolveComparisonScope(
    a.lens_player_id,
    b.lens_player_id,
  );
  const scopeSuffix = combinedLabel ? ` — ${combinedLabel}` : "";
  const title = `${a.name} vs ${b.name}${scopeSuffix} | FlickStat`;
  const description = `Side-by-side comparison of ${a.name} (${a.team_name ?? ""}) and ${b.name} (${b.team_name ?? ""}) — radar percentiles, attacking + creation + defensive stats${combinedLabel ? ` from ${combinedLabel}` : ""}.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [`/api/og/compare/${slugA}/${slugB}`],
    },
    twitter: {
      card: "summary_large_image",
      images: [`/api/og/compare/${slugA}/${slugB}`],
    },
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

  // Both players are scoped to a season before anything is fetched.
  //
  // Prefer the newest season BOTH have played, so a comparison is like for
  // like. get_player_seasons() returns newest-first, so the first of A's
  // seasons that also appears in B's is the newest shared one.
  //
  // When there is no overlap at all — one player only has 2025/26, the other
  // only 2026/27 — each falls back to his own most recent season. That is a
  // cross-season comparison, which is not ideal, but the alternative is
  // blanking one column entirely. The season each column is showing is
  // rendered on the page, so it is stated rather than hidden.
  const { scopeA, scopeB, leagueA, leagueB, combinedLabel, isCrossLeague } =
    await resolveComparisonScope(profileA.lens_player_id, profileB.lens_player_id);

  // Cross-league pairing. Reachable from the search modal, which pools every
  // league we hold — and always reachable by URL, since this route has never
  // had a competition guard any more than it has a position one.
  //
  // It is allowed because most of this page survives the league boundary
  // intact: the stat table is per-90 raw counts, and the shot and touch maps
  // are coordinates. What does NOT survive is the radar. Percentile ranks are
  // computed within (competition, season, position) — see get_player_radar —
  // so "82nd percentile" means 82nd among La Liga midfielders on one polygon
  // and 82nd among Premier League midfielders on the other. The shapes are
  // directly comparable only if you believe the two leagues are equally
  // strong, which is exactly the assumption a reader should be making
  // knowingly rather than by default.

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
    teams,
  ] = await Promise.all([
    scopeA ? getPlayerRadar(profileA.lens_player_id, scopeA) : Promise.resolve(null),
    scopeB ? getPlayerRadar(profileB.lens_player_id, scopeB) : Promise.resolve(null),
    scopeA ? getPlayerEventStats(profileA.lens_player_id, scopeA) : Promise.resolve(null),
    scopeB ? getPlayerEventStats(profileB.lens_player_id, scopeB) : Promise.resolve(null),
    scopeA ? getPlayerLongBallStats(profileA.lens_player_id, scopeA) : Promise.resolve(null),
    scopeB ? getPlayerLongBallStats(profileB.lens_player_id, scopeB) : Promise.resolve(null),
    scopeA ? getPlayerTouchEvents(profileA.lens_player_id, scopeA) : Promise.resolve([]),
    scopeB ? getPlayerTouchEvents(profileB.lens_player_id, scopeB) : Promise.resolve([]),
    isGK && scopeA
      ? getGoalkeeperMatchStats(profileA.lens_player_id, scopeA)
      : Promise.resolve(null),
    isGK && scopeB
      ? getGoalkeeperMatchStats(profileB.lens_player_id, scopeB)
      : Promise.resolve(null),
    scopeA ? getPlayerAppearanceStats(profileA.lens_player_id, scopeA) : Promise.resolve(null),
    scopeB ? getPlayerAppearanceStats(profileB.lens_player_id, scopeB) : Promise.resolve(null),
    scopeA ? getPlayerShots(profileA.lens_player_id, scopeA) : Promise.resolve([]),
    scopeB ? getPlayerShots(profileB.lens_player_id, scopeB) : Promise.resolve([]),
    getTeamsForBadges(),
  ]);

  // Derived stats need the shots array — used for headed-shot count,
  // penalties, free-kick goals, xG-per-shot, conversion rate.
  const derivedA = calculateDerivedStats(profileA, shotsA);
  const derivedB = calculateDerivedStats(profileB, shotsB);

  // Crests for the opponent filters. This read the league table with no league
  // named, which is the Premier League's, so La Liga opponents had none.
  const badges = teams.flatMap((t) =>
    [t.name, ...t.aliases].map((name) => ({ team_name: name, badge_url: t.badge_url })),
  );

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

  // Radar gating. THE VIEW IS THE GATE, and this page must not add a second
  // one. mv_player_radar applies the minutes floor itself, and since 0115
  // that floor moves with the season — half the leading player's minutes,
  // clamped to [180, 900]. get_player_radar additionally returns nothing when
  // the position pool is too small to rank against. So a player who comes
  // back with a radar row has already cleared every bar there is, and
  // re-checking a number here can only disagree with the database.
  //
  // It did disagree. This held a local `RADAR_MIN_MINUTES = 900` which was
  // harmless while the view's floor was also 900, and became wrong the moment
  // the floor could be 180: every early-season player with valid, honestly
  // computed percentiles would have had their radar hidden by a constant on
  // the frontend. The previous bug here was the same shape — the gate read
  // `profileA.minutes_us`, which comes from the v_display_* views and only
  // ever exposes the CURRENT season, so /compare/kylian-mbappe/jarrod-bowen
  // announced "Jarrod Bowen has 0 mins" directly above a shot map rendering
  // his 79 shots from the season being displayed.
  //
  // What remains is the one thing the database cannot decide: a goalkeeper
  // and an outfielder have no shared axis, so that pairing is still refused
  // here. Everything else is the stat table's job — raw counters and per-90,
  // unaffected by any threshold.
  const showRadar = !!radarA && !!radarB && !isGKvsOutfield;

  // Whoever is missing a radar, for the placeholder copy. Their minutes come
  // from the radar row when there is one and the profile only as a last
  // resort — if they had a radar row we would not be explaining its absence.
  const lowMinutesPlayers: { name: string; mins: number }[] = [];
  if (!radarA) lowMinutesPlayers.push({ name: profileA.name, mins: profileA.minutes_us ?? 0 });
  if (!radarB) lowMinutesPlayers.push({ name: profileB.name, mins: profileB.minutes_us ?? 0 });

  // Export context for the Shareable PNG. Single-line, comma-separated
  // — picks up the same styling as the other Shareable headers.
  const exportContext = (
    <>
      <span>{profileA.name}</span>
      <span>vs</span>
      <span>{profileB.name}</span>
      {combinedLabel && (
        <>
          <span>·</span>
          <span>{combinedLabel}</span>
        </>
      )}
    </>
  );

  return (
    <div className="min-h-screen relative">
      <div className="relative max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-4">
        {/* Returns to whichever route this tab came from — the compare flow no
            longer always starts on player A's page (the FPL replacement table
            links straight in from /fantasy/team). Player A is the fallback for
            a shared link or a new tab. See the component. */}
        <CompareBackLink
          fallbackHref={`/player/${slugA}`}
        />

        {/* Header chips are not Shareable — they're page chrome that
            identifies the two players. Each viz below is wrapped in
            its own Shareable so users can export the radar and the
            stat table independently. Both use the iOS-safe
            data-URI + off-screen-clone pipeline from PR #32. */}
        <div className="space-y-5">
          <CompareHeader
            playerA={profileA}
            playerB={profileB}
            leagueA={leagueA}
            leagueB={leagueB}
          />

          <CompareGeneral
            playerA={profileA}
            playerB={profileB}
          />

          {showRadar ? (
            <div className="space-y-2">
              {/* Cross-league note. Sits with the radar, not at the top of the
                  page, because the radar is the only surface the league
                  boundary actually breaks — the stat table is per-90 counts
                  and the maps are coordinates, neither of which is ranked
                  against anything. A page-level banner would have implied the
                  whole comparison was suspect, which would be its own lie.

                  Neutral chrome rather than the amber treatment used for
                  GK-vs-outfield: that one replaces the chart because the
                  chart is meaningless. This one is a caveat on a chart that
                  still says something real. */}
              {isCrossLeague && (
                <div className="rounded-[var(--radius-card)] border border-text-primary/[0.08] bg-text-primary/[0.02] p-3 flex items-start gap-2.5">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-text-primary/35 shrink-0 mt-[1px]"
                    aria-hidden
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                  <p className="text-body-small text-text-primary/60">
                    <span className="text-label-small text-text-primary/85">
                      Different leagues.
                    </span>{" "}
                    {profileA.name} is ranked against{" "}
                    <span className="text-text-primary/75">{leagueA}</span>{" "}
                    players and {profileB.name} against{" "}
                    <span className="text-text-primary/75">{leagueB}</span>{" "}
                    players, so each polygon is measured on its own pool — a
                    high percentile reads as &ldquo;high for that league&rdquo;,
                    not &ldquo;high overall&rdquo;. The per-90 stats and maps
                    further down aren&apos;t ranked against anyone, so those
                    compare directly.
                  </p>
                </div>
              )}

              {/* Cross-outfield caption — both polygons are computed on
                  Player A's position-peer baseline, so reading them as
                  "ranked vs {posA} peers" makes the chart honest about
                  what it shows. Skipped for same-position pairings. */}
              {isCrossOutfield && (
                <p className="text-body-small text-text-primary/45">
                  Both polygons ranked vs{" "}
                  <span className="text-text-primary/70 text-label-small">{posA}s</span>{" "}
                  — {profileB.name}&apos;s shape reflects how a{" "}
                  <span className="text-text-primary/70 text-label-small">{posB}</span>{" "}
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
              <h2 className="text-text-muted text-eyebrow mb-3">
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
                <div className="text-body-small text-text-primary/65">
                  {isGKvsOutfield ? (
                    <p>
                      Radar comparison hidden — a goalkeeper&apos;s
                      metrics (saves, sweeper actions, distribution)
                      don&apos;t overlap meaningfully with an outfield
                      player&apos;s (goals, take-ons, tackles).{" "}
                      <span className="text-text-primary/85 text-label-small">
                        {profileA.name}
                      </span>{" "}
                      is a{" "}
                      <span className="text-text-primary/85 text-label-small">
                        {posA}
                      </span>
                      , {profileB.name} is a{" "}
                      <span className="text-text-primary/85 text-label-small">
                        {posB}
                      </span>
                      .
                    </p>
                  ) : (
                    <>
                      {/* No single minutes figure is quoted here on purpose.
                          The floor moves with the season and is per
                          competition, so a cross-league pairing has TWO of
                          them — naming one would misdescribe the other half
                          of the page. Each player's own total is shown
                          instead, which is the part a reader can act on. */}
                      <p>
                        Radar comparison hidden — not enough minutes in the
                        season shown for stable percentile rankings.{" "}
                        {lowMinutesPlayers.map((p, i) => (
                          <span key={p.name}>
                            {i > 0 && " and "}
                            <span className="text-text-primary/85 text-label-small">
                              {p.name}
                            </span>{" "}
                            has{" "}
                            <span className="text-amber-400/85 text-stat-xs">
                              {p.mins} mins
                            </span>
                          </span>
                        ))}
                        .
                      </p>
                      <p className="mt-1 text-text-primary/40">
                        Stat-by-stat comparison below uses raw season totals
                        and per-90 rates — unaffected by the threshold.
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* The FPL band sits on the seam between the two halves of this
              page: the radar ends "who is the better footballer" and the
              heatmap starts "where do they play". It renders ONLY when both
              players are FPL players, and its own Suspense keeps it off the
              critical path — see the component. */}
          <Suspense fallback={<CompareFplSkeleton />}>
            <CompareFplSection
              lensIdA={profileA.lens_player_id}
              lensIdB={profileB.lens_player_id}
              cA={cA}
              cB={cB}
              shareFilename={`flickstat-compare-fpl-${slugA}-vs-${slugB}`}
              shareTitle={`${profileA.name} vs ${profileB.name} — FPL Head-to-Head`}
              exportContext={exportContext}
            />
          </Suspense>

          <CompareHeatmap
            playerA={profileA}
            playerB={profileB}
            eventsA={touchEventsA}
            eventsB={touchEventsB}
            badges={badges}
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
                badges={badges}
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
                <p className="text-body-small text-text-primary/65">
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
