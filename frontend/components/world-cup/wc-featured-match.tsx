import Image from "next/image";
import Link from "next/link";
import { wcMatchHref, WC_THEME } from "@/lib/constants/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import type { WcFeatured, WcFeaturedKind } from "@/lib/queries/wc/landing";
import type { WcFixtureRow } from "@/types/wc";
import { KickoffTime } from "./kickoff-time";

/**
 * The match pinned at the very top of the hub — the first thing a visitor
 * sees. Shows the live score if a match is in play, else the latest full-time
 * score, else the next kickoff (see getWcFeaturedMatch for the priority).
 *
 * Directly below sits a slim "Predict this match" bar. Predictions lock at
 * kickoff, so when the featured match is live/finished the bar points at the
 * next predictable fixture instead; pre-kickoff it points at the featured
 * match itself. Falls back to the leaderboard when nothing is predictable.
 */

function side(country: string | null, slot: string | null): string {
  return country ?? slot ?? "TBD";
}

function accent(colour: string | null): string {
  return colour ? lightenIfVisible(colour) : WC_THEME.neutralAccent;
}

function Badge({ url, colour }: { url: string | null; colour: string | null }) {
  return url ? (
    <Image src={url} alt="" width={44} height={44} className="h-11 w-11 object-contain shrink-0" />
  ) : (
    <span
      className="h-11 w-11 rounded-full shrink-0"
      style={{ background: accent(colour) }}
    />
  );
}

function StatusPill({ kind }: { kind: WcFeaturedKind }) {
  if (kind === "live") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wide text-emerald-300">
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
        </span>
        Live
      </span>
    );
  }
  if (kind === "result") {
    return (
      <span className="rounded-full bg-white/[0.06] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-white/45">
        Full time
      </span>
    );
  }
  return (
    <span className="rounded-full bg-white/[0.06] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-white/45">
      Up next
    </span>
  );
}

function PredictBar({
  featured,
  nextMatch,
}: {
  featured: WcFeatured;
  nextMatch: WcFixtureRow | null;
}) {
  // Pre-kickoff featured match → predict it; otherwise the next fixture.
  const target =
    featured && featured.kind === "upcoming" ? featured.match : nextMatch;
  const hasTeams = !!(target && target.home_country && target.away_country);

  if (!target) {
    return (
      <Link
        href="/worldcup/leaderboard"
        className="flex items-center justify-center gap-2 rounded-[var(--radius-card)] border border-amber-400/30 bg-amber-400/[0.06] px-4 py-2.5 text-[13px] font-semibold text-amber-200 transition hover:bg-amber-400/[0.12]"
      >
        See the prediction leaderboard →
      </Link>
    );
  }

  const isThis = featured && featured.kind === "upcoming";
  const label = isThis
    ? "Predict this match"
    : hasTeams
      ? `Predict next: ${target.home_country} v ${target.away_country}`
      : "Predict the next match";

  return (
    <Link
      href={`${wcMatchHref(target.match_no)}/predict`}
      className="flex items-center justify-center gap-2 rounded-[var(--radius-card)] border border-amber-400/30 bg-amber-400/[0.06] px-4 py-2.5 text-[13px] font-semibold text-amber-200 transition hover:bg-amber-400/[0.12]"
    >
      <span aria-hidden>▶</span> {label}
    </Link>
  );
}

export function WcFeaturedMatch({
  featured,
  nextMatch,
}: {
  featured: WcFeatured;
  nextMatch: WcFixtureRow | null;
}) {
  if (!featured) return null;

  const { match: m, kind } = featured;
  const showScore = kind === "live" || kind === "result";
  const homeWin = kind === "result" && (m.home_score ?? 0) > (m.away_score ?? 0);
  const awayWin = kind === "result" && (m.away_score ?? 0) > (m.home_score ?? 0);
  const dim = (win: boolean) => (kind === "result" && !win ? "text-white/45" : "text-white");

  const homeAccent = accent(m.home_colour);
  const awayAccent = accent(m.away_colour);

  return (
    <section className="mb-8 lg:max-w-2xl lg:mx-auto">
      <Link href={wcMatchHref(m.match_no)} className="block">
        <div
          className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] px-5 py-5 transition-colors hover:bg-white/[0.03]"
          style={{
            background: `linear-gradient(135deg, ${homeAccent}14, transparent 45%, ${awayAccent}14)`,
          }}
        >
          {/* top row: status + stage/stadium */}
          <div className="mb-4 flex items-center justify-between">
            <StatusPill kind={kind} />
            <span className="font-mono text-[10px] uppercase tracking-wide text-white/35 truncate pl-3">
              {m.stage ?? "World Cup 2026"}
            </span>
          </div>

          {/* teams + score */}
          <div className="flex items-center gap-3">
            {/* Home */}
            <div className="flex flex-1 items-center justify-end gap-2.5 min-w-0">
              <span className={`text-[15px] font-bold truncate ${dim(homeWin)}`}>
                {side(m.home_country, m.home_slot_label)}
              </span>
              <Badge url={m.home_badge} colour={m.home_colour} />
            </div>

            {/* Score / kickoff */}
            <div className="shrink-0 px-1 text-center">
              {showScore ? (
                <span className="font-mono text-[26px] font-black tracking-wider text-white whitespace-nowrap">
                  {m.home_score ?? 0}<span className="text-white/30">–</span>{m.away_score ?? 0}
                </span>
              ) : (
                <KickoffTime
                  iso={m.kickoff_utc}
                  compact
                  className="font-mono text-[12px] text-white/55 whitespace-nowrap"
                />
              )}
            </div>

            {/* Away */}
            <div className="flex flex-1 items-center gap-2.5 min-w-0">
              <Badge url={m.away_badge} colour={m.away_colour} />
              <span className={`text-[15px] font-bold truncate ${dim(awayWin)}`}>
                {side(m.away_country, m.away_slot_label)}
              </span>
            </div>
          </div>
        </div>
      </Link>

      <div className="mt-2.5">
        <PredictBar featured={featured} nextMatch={nextMatch} />
      </div>
    </section>
  );
}
