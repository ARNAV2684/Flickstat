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
import { Shareable } from "@/components/ui/shareable";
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
 * a Highlights card above a Summary / Stats tab toggle, and each shareable viz is
 * wrapped in <Shareable> for the export-to-PNG / native-share affordance.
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

/** Short date for the Shareable export context, e.g. "Sun 24 May 2026". */
function formatMatchDateShort(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const slugify = (s: string) => s.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");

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

  // Export-only context line on every shared PNG: home · score · away · date.
  const exportContext = (
    <>
      <span>{homeTeam}</span>
      <span>
        {match.home_score ?? 0}&nbsp;–&nbsp;{match.away_score ?? 0}
      </span>
      <span>{awayTeam}</span>
      <span>·</span>
      <span>{formatMatchDateShort(match.kickoff_utc)}</span>
    </>
  );
  const fileBase = `flickstat-wc-${slugify(homeTeam)}-vs-${slugify(awayTeam)}`;
  const titleBase = `${homeTeam} vs ${awayTeam}`;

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
      <h2 className="mb-3 font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25">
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

              {/* Condensed key stats — full breakdown lives in the Stats tab */}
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
                <Shareable
                  filename={`${fileBase}-shotmap`}
                  shareTitle={`${titleBase} — Shot Map`}
                  exportContext={exportContext}
                >
                  <ShotMap
                    shots={shots}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeColour={vizHomeColour}
                    awayColour={vizAwayColour}
                    lineups={lineups.length > 0 ? lineups : null}
                  />
                </Shareable>
              )}

              {(shots.length > 0 || keyEvents.length > 0) && (
                <Shareable
                  filename={`${fileBase}-momentum`}
                  shareTitle={`${titleBase} — Match Momentum`}
                  exportContext={exportContext}
                >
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
                </Shareable>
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
                <Shareable
                  filename={`${fileBase}-match-stats`}
                  shareTitle={`${titleBase} — Match Stats`}
                  exportContext={exportContext}
                >
                  <StatBars
                    stats={teamStats}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                  />
                </Shareable>
              )}

              {flankStats && (
                <Shareable
                  filename={`${fileBase}-final-third`}
                  shareTitle={`${titleBase} — Final Third Entries`}
                  exportContext={exportContext}
                >
                  <FlankAttack
                    flankStats={flankStats}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                  />
                </Shareable>
              )}

              {heatmap && (
                <Shareable
                  filename={`${fileBase}-zone-dominance`}
                  shareTitle={`${titleBase} — Zone Dominance`}
                  exportContext={exportContext}
                >
                  <MatchHeatmap
                    heatmap={heatmap}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                  />
                </Shareable>
              )}

              {passNetwork && (
                <Shareable
                  filename={`${fileBase}-pass-network`}
                  shareTitle={`${titleBase} — Pass Networks`}
                  exportContext={exportContext}
                >
                  <MatchPassNetwork
                    passNetwork={passNetwork}
                    homeTeam={homeTeam}
                    awayTeam={awayTeam}
                    homeBadge={homeBadge}
                    awayBadge={awayBadge}
                    homeColour={homeColour}
                    awayColour={awayColour}
                    homeScore={match.home_score}
                    awayScore={match.away_score}
                  />
                </Shareable>
              )}

              {playerStats.length > 0 && (
                <Shareable
                  filename={`${fileBase}-player-comparison`}
                  shareTitle={`${titleBase} — Player Comparison`}
                  exportContext={exportContext}
                >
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
                </Shareable>
              )}
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {PENDING_VIEWS.map((v) => (
            <div
              key={v.title}
              className="rounded-[var(--radius-card)] border border-dashed border-text-primary/[0.1] bg-text-primary/[0.012] p-5 text-center"
            >
              <p className="text-[14px] font-semibold text-text-primary/70">{v.title}</p>
              <p className="mt-1 text-[12px] text-text-primary/35">{v.desc}</p>
              <p className="mt-3 font-mono text-[11px] uppercase tracking-wide text-text-primary/30">
                {match.status === "finished" ? "Coming soon" : "Available after kickoff"}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
