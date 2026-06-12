import { StatBars } from "@/components/match/stat-bars";
import { ShotMap } from "@/components/match/shot-map";
import { XgBar } from "@/components/match/xg-bar";
import { MatchMomentum } from "@/components/match/match-momentum";
import { MatchHeatmap } from "@/components/match/match-heatmap";
import { MatchPassNetwork } from "@/components/match/match-pass-network";
import { FlankAttack } from "@/components/match/flank-attack";
import { PlayerScatter } from "@/components/match/player-scatter";
import { FormationDisplay } from "@/components/match/formation-display";
import { KeyEventsTimeline } from "@/components/match/key-events-timeline";
import { MatchTabs } from "@/components/match/match-tabs";
import {
  getWcMatchTeamStats,
  getWcMatchShots,
  getWcMatchKeyEvents,
  getWcMatchMomentumEvents,
  getWcMatchHeatmap,
  getWcMatchPassNetwork,
  getWcMatchLineups,
  getWcMatchFlankStats,
  getWcMatchPlayerStats,
} from "@/lib/queries/wc/match-analysis";
import { lightenIfVisible, getMatchColours } from "@/lib/utils/match-colors";
import type { WcMatchDetail } from "@/types/wc";

/**
 * Per-match analysis. Reuses the EPL/UCL viz components, fed by WC readers
 * (`lib/queries/wc/match-analysis`) that transform the BSD/WhoScored raw tables
 * into the shapes those components expect. Structure mirrors the EPL match page:
 * a Highlights card above a Summary / Stats tab toggle.
 *
 * Every card is conditional on its data, so pre-kickoff (and for any feed not
 * yet landed) the page degrades gracefully — when nothing is wired yet we show
 * the original "Available after kickoff" scaffold so the section is never empty.
 */

const NEUTRAL = "#9ca3af";

const PENDING_VIEWS = [
  { title: "Lineups", desc: "Starting XI, formations and subs" },
  { title: "Shot Map", desc: "Every shot, placement and xG" },
  { title: "Pass Network", desc: "Build-up shape and link-up play" },
  { title: "Heatmaps", desc: "Where each side controlled the pitch" },
  { title: "Momentum & xG", desc: "Pressure swings and the xG race" },
];

export async function WcMatchAnalysis({ match }: { match: WcMatchDetail }) {
  const n = match.match_no;

  const [teamStats, shots, keyEvents, momentumEvents, heatmap, passNetwork, lineups, flankStats, playerStats] =
    await Promise.all([
      getWcMatchTeamStats(n),
      getWcMatchShots(n),
      getWcMatchKeyEvents(n),
      getWcMatchMomentumEvents(n),
      getWcMatchHeatmap(n),
      getWcMatchPassNetwork(n),
      getWcMatchLineups(n),
      getWcMatchFlankStats(n),
      getWcMatchPlayerStats(n),
    ]);

  const homeTeam = match.home?.country_name ?? match.home_slot_label ?? "Home";
  const awayTeam = match.away?.country_name ?? match.away_slot_label ?? "Away";
  const homeBadge = match.home?.badge_url ?? null;
  const awayBadge = match.away?.badge_url ?? null;

  // Per-team viz keep each nation's own (legibility-lifted) colour. The two
  // "mixed-canvas" viz (shot map + xG bar) clash-resolve so two similar kits
  // stay distinguishable on the same pitch.
  const homeColour = lightenIfVisible(match.home?.colour_primary ?? NEUTRAL);
  const awayColour = lightenIfVisible(match.away?.colour_primary ?? NEUTRAL);
  const { homeColor: vizHomeColour, awayColor: vizAwayColour } = getMatchColours(
    { primary: match.home?.colour_primary ?? null, secondary: null },
    { primary: match.away?.colour_primary ?? null, secondary: null },
  );

  const hasAny =
    teamStats ||
    shots.length > 0 ||
    keyEvents.length > 0 ||
    heatmap ||
    passNetwork ||
    lineups.length > 0 ||
    flankStats ||
    playerStats.length > 0;

  return (
      <section>
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-[2.5px] text-white/25">
          Match analysis
        </h2>

        {hasAny ? (
          <MatchTabs
            summaryTab={
              <div className="space-y-6">
                {keyEvents.length > 0 && (
                  <KeyEventsTimeline
                    events={keyEvents}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeColour={homeColour}
                    awayColour={awayColour}
                    playerHrefBase="/worldcup/player/"
                  />
                )}

                {lineups.length > 0 && (
                  <FormationDisplay
                    lineups={lineups}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                    playerHrefBase="/worldcup/player/"
                  />
                )}

                {teamStats && (
                  <StatBars
                    variant="compact"
                    stats={teamStats}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                  />
                )}

                {shots.length > 0 && (
                  <ShotMap
                    shots={shots}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeColour={vizHomeColour}
                    awayColour={vizAwayColour}
                    lineups={lineups.length > 0 ? lineups : null}
                  />
                )}

                {(shots.length > 0 || keyEvents.length > 0) && (
                  <MatchMomentum
                    shots={shots}
                    keyEvents={keyEvents}
                    momentumEvents={momentumEvents}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                  />
                )}

                {shots.length > 0 && (
                  <XgBar
                    shots={shots}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeScore={match.home_score}
                    awayScore={match.away_score}
                    homeColour={vizHomeColour}
                    awayColour={vizAwayColour}
                  />
                )}
              </div>
            }
            statsTab={
              <div className="space-y-6">
                {teamStats && (
                  <StatBars
                    stats={teamStats}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                  />
                )}

                {heatmap && (
                  <MatchHeatmap
                    heatmap={heatmap}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                  />
                )}

                {passNetwork && (
                  <MatchPassNetwork
                    passNetwork={passNetwork}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                  />
                )}

                {flankStats && (
                  <FlankAttack
                    flankStats={flankStats}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                  />
                )}

                {playerStats.length > 0 && (
                  <PlayerScatter
                    players={playerStats}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                    homeScore={match.home_score}
                    awayScore={match.away_score}
                  />
                )}
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {PENDING_VIEWS.map((v) => (
              <div
                key={v.title}
                className="rounded-[var(--radius-card)] border border-dashed border-white/[0.1] bg-white/[0.012] p-5 text-center"
              >
                <p className="text-[14px] font-semibold text-white/70">{v.title}</p>
                <p className="mt-1 text-[12px] text-white/35">{v.desc}</p>
                <p className="mt-3 font-mono text-[11px] uppercase tracking-wide text-white/30">
                  {match.status === "finished" ? "Coming soon" : "Available after kickoff"}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
  );
}
