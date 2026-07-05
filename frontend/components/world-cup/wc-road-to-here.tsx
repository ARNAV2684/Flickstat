import Image from "next/image";
import Link from "next/link";
import { wcMatchHref } from "@/lib/constants/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { matchResult } from "@/lib/utils/match-result";
import type { TeamPrematchProfile, PrematchResult } from "@/lib/queries/wc/prematch";

/**
 * "Road to here" — each team's last 3 finished results displayed as a compact
 * form strip. Shows the opponent badge, scoreline (with the penalty tally in
 * parens when a knockout went to a shootout, same convention as the hub's
 * Recent Results), and a W/D/L colour indicator. Gives instant context: did
 * this team cruise the group or scrape through on penalties?
 */

/**
 * W/D/L from THIS team's perspective, via the shared matchResult() util —
 * regulation score decides it; a level score falls back to extra_time_score,
 * then penalty_shootout (see lib/utils/match-result.ts). A genuine draw (group
 * stage only) has neither, so it correctly stays "D".
 */
function resultOutcome(r: PrematchResult): "W" | "D" | "L" {
  const { homeWin, awayWin } = matchResult(r);
  if (r.was_home) return homeWin ? "W" : awayWin ? "L" : "D";
  return awayWin ? "W" : homeWin ? "L" : "D";
}

const OUTCOME_COLOUR = {
  W: "bg-emerald-500/80",
  D: "bg-amber-400/70",
  L: "bg-rose-500/70",
} as const;

const OUTCOME_TEXT = {
  W: "text-emerald-400",
  D: "text-amber-300",
  L: "text-rose-400",
} as const;

function ResultRow({ r }: { r: PrematchResult }) {
  const outcome = resultOutcome(r);
  const scored = r.was_home ? r.home_score : r.away_score;
  const conceded = r.was_home ? r.away_score : r.home_score;
  // Penalty tally from THIS team's perspective (was_home flips which side of
  // the shootout is "scored" vs "conceded"), same pens display as the hub's
  // Recent Results / FixtureRow.
  const scoredPens = r.was_home ? r.penalty_shootout?.home : r.penalty_shootout?.away;
  const concededPens = r.was_home ? r.penalty_shootout?.away : r.penalty_shootout?.home;
  const oppName = r.opponent?.country_name ?? r.opponent_slot_label ?? "TBD";

  return (
    <Link
      href={wcMatchHref(r.match_no)}
      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 hover:bg-text-primary/[0.03] transition-colors"
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-black text-white ${OUTCOME_COLOUR[outcome]}`}
      >
        {outcome}
      </span>
      {r.opponent?.badge_url ? (
        <Image
          src={r.opponent.badge_url}
          alt={oppName}
          width={20}
          height={20}
          className="shrink-0 object-contain"
        />
      ) : (
        <span className="h-5 w-5 shrink-0 rounded-full bg-text-primary/[0.08]" />
      )}
      <span className="flex-1 truncate text-[13px] font-medium text-text-primary/70">vs {oppName}
      </span>
      <span className={`font-mono text-[14px] font-bold tabular-nums ${OUTCOME_TEXT[outcome]}`}>
        {scored ?? 0}
        {r.penalty_shootout && (
          <span className="text-[10px] font-semibold text-text-primary/35 tracking-normal">
            ({scoredPens})
          </span>
        )}
        –
        {conceded ?? 0}
        {r.penalty_shootout && (
          <span className="text-[10px] font-semibold text-text-primary/35 tracking-normal">
            ({concededPens})
          </span>
        )}
      </span>
    </Link>
  );
}

function TeamColumn({
  team,
  accent,
}: {
  team: TeamPrematchProfile;
  accent: string;
}) {
  const { form } = team;
  return (
    <div className="flex-1 min-w-0">
      {/* Team header */}
      <div className="flex items-center gap-2 mb-3">
        {team.badge_url && (
          <Image src={team.badge_url} alt="" width={22} height={22} className="object-contain" />
        )}
        <span className="text-[14px] font-semibold text-text-primary/90 truncate">
          {team.country_name}
        </span>
      </div>

      {/* Group form summary */}
      {/* <div className="flex items-center gap-3 mb-3 px-1">
        <span className="font-mono text-[11px] uppercase tracking-wide text-white/35">
          {form.won}W {form.drawn}D {form.lost}L
        </span>
        <span className="font-mono text-[11px] text-white/25">·</span>
        <span className="font-mono text-[11px] text-white/45 tabular-nums">
          {form.gf}:{form.ga}
        </span>
        <span
          className="ml-auto rounded-md px-2 py-0.5 font-mono text-[11px] font-bold"
          style={{ background: `${accent}18`, color: accent }}
        >
          {form.points} pts
        </span>
      </div> */}

      {/* Result rows */}
      <div className="space-y-0.5">
        {team.recent_results.map((r) => (
          <ResultRow key={r.match_no} r={r} />
        ))}
        {team.recent_results.length === 0 && (
          <p className="px-3 py-2 text-[12px] text-text-primary/30 italic">No results yet</p>
        )}
      </div>
    </div>
  );
}

export function WcRoadToHere({
  home,
  away,
  homeColour,
  awayColour,
}: {
  home: TeamPrematchProfile;
  away: TeamPrematchProfile;
  homeColour: string;
  awayColour: string;
}) {
  if (home.recent_results.length === 0 && away.recent_results.length === 0) {
    return null;
  }

  return (
    <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-5">
      <div className="pointer-events-none absolute bottom-1/2 left-0 right-1/2 top-0 rounded-tl-[var(--radius-card)] bg-gradient-to-br from-text-primary/[0.012] to-transparent" />

      <p className="relative mb-4 font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/40">
        Recent form
      </p>

      <div className="relative flex flex-col md:flex-row gap-6">
        <TeamColumn team={home} accent={homeColour} />
        <div className="hidden md:block w-px bg-text-primary/[0.06] self-stretch" />
        <div className="md:hidden h-px bg-text-primary/[0.06]" />
        <TeamColumn team={away} accent={awayColour} />
      </div>
    </section>
  );
}
