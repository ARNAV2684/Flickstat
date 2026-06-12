import { StatBars } from "@/components/match/stat-bars";
import { getWcMatchTeamStats } from "@/lib/queries/wc/match-analysis";
import type { WcMatchDetail } from "@/types/wc";

/**
 * Per-match analysis. Reuses the EPL/UCL viz components, fed by WC readers
 * (`lib/queries/wc/match-analysis`) that transform the BSD/WhoScored raw tables
 * into the shapes those components expect. Cards with no data yet (pre-kickoff,
 * or a feed not wired) fall back to an "Available after kickoff" placeholder, so
 * the structure is always present.
 *
 * Wired: Match Stats (BSD team stats). Pending: Lineups, Shot Map, Pass Network,
 * Heatmaps, Momentum.
 */

const PENDING_VIEWS = [
  { title: "Lineups", desc: "Starting XI, formations and subs" },
  { title: "Shot Map", desc: "Every shot, placement and xG" },
  { title: "Pass Network", desc: "Build-up shape and link-up play" },
  { title: "Heatmaps", desc: "Where each side controlled the pitch" },
  { title: "Momentum & xG", desc: "Pressure swings and the xG race" },
];

const NEUTRAL = "#9ca3af";

export async function WcMatchAnalysis({ match }: { match: WcMatchDetail }) {
  const teamStats = await getWcMatchTeamStats(match.match_no);

  const homeTeam = match.home?.country_name ?? match.home_slot_label ?? "Home";
  const awayTeam = match.away?.country_name ?? match.away_slot_label ?? "Away";

  return (
    <section>
      <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-white/25 mb-3">
        Match analysis
      </h2>

      {teamStats && (
        <div className="mb-4 rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-5">
          <StatBars
            stats={teamStats}
            homeTeam={homeTeam}
            awayTeam={awayTeam}
            homeBadge={match.home?.badge_url ?? null}
            awayBadge={match.away?.badge_url ?? null}
            homeColour={match.home?.colour_primary ?? NEUTRAL}
            awayColour={match.away?.colour_primary ?? NEUTRAL}
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
    </section>
  );
}
