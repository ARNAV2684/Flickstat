import Image from "next/image";
import Link from "next/link";
import { wcMatchHref, WC_THEME } from "@/lib/constants/wc";
import { KickoffTime } from "./kickoff-time";
import type { WcFixtureRow } from "@/types/wc";

/**
 * The hub's "living dashboard" header strip — the 4–5 closest fixtures and the
 * most recent results, side by side on desktop (mirrors the EPL
 * components/home/fixtures-section.tsx layout). Saves the old two-click trip
 * through a group page. Rows open the standalone match page. Each side hides
 * itself when empty, so pre-tournament only Upcoming shows and Recent appears
 * automatically once results land.
 */

function sideName(country: string | null, slot: string | null): string {
  return country ?? slot ?? "TBD";
}

function Badge({ url, colour }: { url: string | null; colour: string | null }) {
  return url ? (
    <Image src={url} alt="" width={20} height={20} className="object-contain shrink-0" />
  ) : (
    <span
      className="w-5 h-5 rounded-full shrink-0"
      style={{ background: colour ?? WC_THEME.neutralAccent }}
    />
  );
}

/** Regulation score decides it; a level score falls back to extra_time_score
 *  (decisive ET play settles it without penalties), then penalty_shootout if
 *  ET was ALSO level (knockout matches only — get_wc_recent_results joins both
 *  in from wc_raw_bsd_matches). A genuine draw has neither, so both sides
 *  correctly come back false. */
function matchResult(m: WcFixtureRow): { homeWin: boolean; awayWin: boolean } {
  const hs = m.home_score ?? 0;
  const as = m.away_score ?? 0;
  if (hs !== as) return { homeWin: hs > as, awayWin: as > hs };
  const et = m.extra_time_score;
  if (et && et.home !== et.away) return { homeWin: et.home > et.away, awayWin: et.away > et.home };
  const pens = m.penalty_shootout;
  if (pens) return { homeWin: pens.home > pens.away, awayWin: pens.away > pens.home };
  return { homeWin: false, awayWin: false };
}

/** Small "won this match" tag beside the winner's name — plain, boundaryless
 *  green mono letter (no pill/box), so a match decided on penalties (level
 *  scoreline) reads as clearly as a regulation win at a glance. */
function WinBadge() {
  return (
    <span className="text-[10px] font-black text-green-400 font-mono leading-none shrink-0">
      W
    </span>
  );
}

function FixtureRow({ m, mode }: { m: WcFixtureRow; mode: "upcoming" | "result" }) {
  const { homeWin, awayWin } = matchResult(m);
  const dim = (win: boolean) => (mode === "result" && !win ? "text-white/35" : "text-white/70");

  return (
    <Link href={wcMatchHref(m.match_no)} className="block">
      <div className="py-2.5 px-3 rounded-xl hover:bg-white/[0.02] transition-colors">
        {/* Line 1: date + kickoff (or Full time). On its own row so the matchup
            below gets the full width and the team names stop truncating. */}
        {mode === "upcoming" ? (
          <KickoffTime
            iso={m.kickoff_utc}
            compact
            className="font-mono text-[10px] text-white/30 whitespace-nowrap"
          />
        ) : (
          <span className="font-mono text-[10px] uppercase tracking-wide text-white/25">
            Full time
          </span>
        )}

        {/* Line 2: the matchup, spanning the full row width */}
        <div className="mt-1.5 flex items-center gap-2">
          {/* Home */}
          <div className="flex-1 flex items-center justify-end gap-1.5 min-w-0">
            {mode === "result" && homeWin && <WinBadge />}
            <span className={`text-[13px] font-semibold truncate ${dim(homeWin)}`}>
              {sideName(m.home_country, m.home_slot_label)}
            </span>
            <Badge url={m.home_badge} colour={m.home_colour} />
          </div>

          {/* Score / vs */}
          <div
            className={`font-mono text-[13px] font-black text-center shrink-0 tracking-wider whitespace-nowrap ${
              mode === "result" && m.penalty_shootout ? "w-[76px]" : "w-[52px]"
            }`}
          >
            {mode === "result" ? (
              <span className="text-white/60">
                {m.home_score}
                {m.penalty_shootout && (
                  <span className="text-[10px] font-semibold text-white/35 tracking-normal">
                    ({m.penalty_shootout.home})
                  </span>
                )}
                {" - "}
                {m.away_score}
                {m.penalty_shootout && (
                  <span className="text-[10px] font-semibold text-white/35 tracking-normal">
                    ({m.penalty_shootout.away})
                  </span>
                )}
              </span>
            ) : (
              <span className="text-white/30 uppercase">vs</span>
            )}
          </div>

          {/* Away */}
          <div className="flex-1 flex items-center gap-1.5 min-w-0">
            <Badge url={m.away_badge} colour={m.away_colour} />
            <span className={`text-[13px] font-semibold truncate ${dim(awayWin)}`}>
              {sideName(m.away_country, m.away_slot_label)}
            </span>
            {mode === "result" && awayWin && <WinBadge />}
          </div>
        </div>
      </div>
    </Link>
  );
}

function Panel({
  label,
  rows,
  mode,
}: {
  label: string;
  rows: WcFixtureRow[];
  mode: "upcoming" | "result";
}) {
  if (rows.length === 0) return null;
  return (
    <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden relative">
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-white/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />
      <div className="px-4 pt-4 pb-1 relative">
        <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-white/25 mb-0.5">
          {label}
        </p>
      </div>
      <div className="px-1 pb-2 relative">
        {rows.map((m) => (
          <FixtureRow key={m.match_no} m={m} mode={mode} />
        ))}
      </div>
      <div className="h-[1px] bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />
    </div>
  );
}

const TWO_COL = "lg:grid lg:grid-cols-2 lg:gap-6 space-y-8 lg:space-y-0";

export function WcFixturesStrip({
  upcoming,
  results,
}: {
  upcoming: WcFixtureRow[];
  results: WcFixtureRow[];
}) {
  if (upcoming.length === 0 && results.length === 0) return null;

  // Results in → symmetric Upcoming | Recent Results.
  if (results.length > 0) {
    return (
      <section className={TWO_COL}>
        <Panel label="Upcoming Fixtures" rows={upcoming.slice(0, 6)} mode="upcoming" />
        <Panel label="Recent Results" rows={results} mode="result" />
      </section>
    );
  }

  // No results yet (pre-tournament): fill BOTH columns with upcoming fixtures,
  // split chronologically, so the right side isn't dead space.
  if (upcoming.length > 5) {
    const half = Math.ceil(upcoming.length / 2);
    return (
      <section className={TWO_COL}>
        <Panel label="Upcoming Fixtures" rows={upcoming.slice(0, half)} mode="upcoming" />
        <Panel label="Later Fixtures" rows={upcoming.slice(half)} mode="upcoming" />
      </section>
    );
  }

  // Few fixtures, no results → a single centered, width-capped column.
  return (
    <section className="lg:max-w-2xl lg:mx-auto">
      <Panel label="Upcoming Fixtures" rows={upcoming} mode="upcoming" />
    </section>
  );
}
