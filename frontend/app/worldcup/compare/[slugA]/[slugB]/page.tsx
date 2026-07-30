import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

import { getWcPlayerProfile } from "@/lib/queries/wc/players";
import {
  getWcPlayerRadar,
  getWcPlayerTournamentStats,
  getWcPlayerEventStats,
  getWcPlayerShots,
  getWcPlayerTouchEvents,
  getWcPlayerDefensiveRecord,
} from "@/lib/queries/wc/player-analysis";
import { wcCompareProfile, wcCompareInput } from "@/lib/queries/wc/compare-input";
import { getWcAxesByProfile, wcPositionBucket } from "@/lib/utils/wc/radar-axes";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { CompareHeader } from "@/components/compare/compare-header";
import { CompareRadar } from "@/components/compare/compare-radar";
import { CompareStatTable } from "@/components/compare/compare-stat-table";
import { CompareShotMap } from "@/components/compare/compare-shot-map";
import { CompareHeatmap } from "@/components/compare/compare-heatmap";
import { Shareable } from "@/components/ui/shareable";

/**
 * World Cup 2026 — head-to-head compare. Route:
 * `/worldcup/compare/[slugA]/[slugB]`.
 *
 * Reuses the EPL compare components (header / radar / stat table / shot map /
 * heatmap) fed by a WC→EPL data adapter, so it matches the EPL compare polish
 * with WC branding + data. Deliberately simpler in ONE respect: the World Cup
 * is a single neutral-venue tournament, so there is no home/away split and no
 * league standings (we pass `standings=[]` — the opponent filter still builds
 * from each player's match context). The opponent picker (player page) is
 * scoped to the same position bucket, so radar/stat baselines line up.
 */

interface PageProps {
  params: Promise<{ slugA: string; slugB: string }>;
}

const NEUTRAL = "#9ca3af";

export async function generateStaticParams() {
  return [{ slugA: "_a", slugB: "_b" }];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slugA, slugB } = await params;
  const [a, b] = await Promise.all([getWcPlayerProfile(slugA), getWcPlayerProfile(slugB)]);
  if (!a || !b) return { title: "Compare · World Cup 2026 | FlickStat" };
  const title = `${a.full_name} vs ${b.full_name} — World Cup 2026 | FlickStat`;
  const description = `Head-to-head: ${a.full_name} (${a.nation?.country_name ?? ""}) vs ${b.full_name} (${b.nation?.country_name ?? ""}) — radar, stats, shot maps & heatmaps from the 2026 World Cup.`;
  return { title, description, openGraph: { title, description } };
}

export default async function WcComparePage({ params }: PageProps) {
  const { slugA, slugB } = await params;

  const [profileA, profileB] = await Promise.all([
    getWcPlayerProfile(slugA),
    getWcPlayerProfile(slugB),
  ]);
  if (!profileA || !profileB) notFound();
  if (profileA.lens_wc_player_id === profileB.lens_wc_player_id) notFound();

  const idA = profileA.lens_wc_player_id;
  const idB = profileB.lens_wc_player_id;

  const [radarA, radarB, tsA, tsB, evA, evB, shotsA, shotsB, touchesA, touchesB] =
    await Promise.all([
      getWcPlayerRadar(idA),
      getWcPlayerRadar(idB),
      getWcPlayerTournamentStats(idA),
      getWcPlayerTournamentStats(idB),
      getWcPlayerEventStats(idA),
      getWcPlayerEventStats(idB),
      getWcPlayerShots(idA),
      getWcPlayerShots(idB),
      getWcPlayerTouchEvents(idA),
      getWcPlayerTouchEvents(idB),
    ]);

  const positionCat = radarA?.position_category ?? wcPositionBucket(profileA.position);
  const isGK = positionCat === "Goalkeeper";

  // Goals conceded / clean sheets surface for defenders (Defensive section) and
  // goalkeepers (Goalkeeping section: GC / CS / Save%) → derive for both.
  const needsDefRecord = positionCat === "Defender" || isGK;
  const [defA, defB] = needsDefRecord
    ? await Promise.all([getWcPlayerDefensiveRecord(idA), getWcPlayerDefensiveRecord(idB)])
    : [null, null];

  // Rows the WC flow has no data source for — omit (not "—") so they don't read
  // as the player lacking the skill.
  const HIDE_STATS = ["Long Ball Accuracy", "Penalties Faced", "Penalties Saved"];

  const nameA = profileA.full_name;
  const nameB = profileB.full_name;
  const cA = lightenIfVisible(profileA.nation?.colour_primary ?? NEUTRAL);
  const cB = lightenIfVisible(
    profileB.nation?.colour_primary ?? profileB.nation?.colour_secondary ?? "#f5b945",
  );

  // Rich compare needs tournament aggregates on both sides (the picker
  // guarantees this; a hand-typed URL with a benched player may not).
  const showRich = !!tsA && !!tsB;
  const profA = showRich ? wcCompareProfile(profileA, tsA!, evA) : null;
  const profB = showRich ? wcCompareProfile(profileB, tsB!, evB) : null;
  const showRadar = !!radarA && !!radarB;

  const exportContext = (
    <>
      <span>{nameA}</span>
      <span>vs</span>
      <span>{nameB}</span>
      <span>·</span>
      <span>World Cup 2026</span>
    </>
  );

  return (
    <div className="min-h-screen relative">
      <div className="relative max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-4">
        <Link
          href={`/worldcup/player/${slugA}`}
          className="inline-flex items-center gap-1 text-text-muted text-sm mb-4 hover:text-accent transition-colors"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0">
            <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Back to {nameA}
        </Link>

        <div className="space-y-5">
          {profA && profB ? (
            <CompareHeader playerA={profA} playerB={profB} />
          ) : (
            <div className="flex items-center justify-center gap-3 text-center">
              <span className="text-[15px] font-semibold" style={{ color: cA }}>{nameA}</span>
              <span className="text-[11px] font-mono uppercase tracking-widest text-text-primary/35">vs</span>
              <span className="text-[15px] font-semibold" style={{ color: cB }}>{nameB}</span>
            </div>
          )}

          {showRadar && (
            <Shareable
              filename={`flickstat-wc-compare-radar-${slugA}-vs-${slugB}`}
              shareTitle={`${nameA} vs ${nameB} — World Cup Radar`}
              bgColor="#0a0a0a"
              exportContext={exportContext}
            >
              <CompareRadar
                radarA={radarA!}
                radarB={radarB!}
                nameA={nameA}
                nameB={nameB}
                colourA={cA}
                colourB={cB}
                positionCategory={positionCat}
                axesByProfile={getWcAxesByProfile(positionCat)}
              />
            </Shareable>
          )}

          {showRich && (
            <Shareable
              filename={`flickstat-wc-compare-stats-${slugA}-vs-${slugB}`}
              shareTitle={`${nameA} vs ${nameB} — World Cup Stats`}
              bgColor="#0a0a0a"
              exportContext={exportContext}
            >
              <CompareStatTable
                playerA={wcCompareInput(profileA, tsA!, evA, shotsA, defA, isGK)}
                playerB={wcCompareInput(profileB, tsB!, evB, shotsB, defB, isGK)}
                positionCategory={positionCat}
                nameA={nameA}
                nameB={nameB}
                colourA={cA}
                colourB={cB}
                hideStats={HIDE_STATS}
              />
            </Shareable>
          )}

          {!isGK && profA && profB && (shotsA.length > 0 || shotsB.length > 0) && (
            <Shareable
              filename={`flickstat-wc-compare-shotmap-${slugA}-vs-${slugB}`}
              shareTitle={`${nameA} vs ${nameB} — World Cup Shot Map`}
              bgColor="#0a0a0a"
              exportContext={exportContext}
            >
              <CompareShotMap
                playerA={profA}
                playerB={profB}
                shotsA={shotsA}
                shotsB={shotsB}
                colourA={cA}
                colourB={cB}
                standings={[]}
              />
            </Shareable>
          )}

          {profA && profB && (touchesA.length > 0 || touchesB.length > 0) && (
            <Shareable
              filename={`flickstat-wc-compare-heatmap-${slugA}-vs-${slugB}`}
              shareTitle={`${nameA} vs ${nameB} — World Cup Heatmap`}
              bgColor="#0a0a0a"
              exportContext={exportContext}
            >
              <CompareHeatmap
                playerA={profA}
                playerB={profB}
                eventsA={touchesA}
                eventsB={touchesB}
                standings={[]}
              />
            </Shareable>
          )}

          {!showRich && (
            <p className="text-[12px] leading-relaxed text-text-primary/55">
              Full comparison appears once both players have featured enough in
              the tournament.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
