import Link from "next/link";
import { WC_THEME } from "@/lib/constants/wc";
import type { WcBracketMatch } from "@/types/wc";

/**
 * Hub bracket teaser. Shows the business end — both semi-finals, the
 * third-place match, and the final — using slot labels until teams
 * qualify ("Winner Match 101"). Links to the full /worldcup/bracket page.
 */

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** Knockout kickoffs are date-level (time TBD); show the date only,
 *  TZ-safe by reading the YYYY-MM-DD parts directly (no Date parsing). */
function matchDate(kickoff: string | null): string {
  if (!kickoff) return "TBD";
  const m = kickoff.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "TBD";
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${month} ${Number(m[3])}` : "TBD";
}

function TeaserMatch({
  match,
  emphasis,
}: {
  match: WcBracketMatch;
  emphasis?: boolean;
}) {
  const home = match.home_slot_label ?? "TBD";
  const away = match.away_slot_label ?? "TBD";

  return (
    <div
      className="rounded-[var(--radius-card)] border px-4 py-3"
      style={{
        borderColor: emphasis ? `${WC_THEME.gold}55` : "rgba(var(--fs-ink-rgb),0.04)",
        background: emphasis
          ? `linear-gradient(135deg, ${WC_THEME.gold}0e, transparent 55%)`
          : "rgba(var(--fs-ink-rgb),0.018)",
      }}
    >
      <div className="flex items-center justify-between mb-2">
        <span
          className="font-mono text-[11px] uppercase tracking-wide"
          style={{ color: emphasis ? WC_THEME.gold : "rgba(var(--fs-ink-rgb),0.4)" }}
        >
          {match.stage}
        </span>
        <span className="font-mono text-[12px] text-text-primary/35">
          {matchDate(match.kickoff_utc)}
        </span>
      </div>
      <div className="space-y-1">
        <p className="text-[14px] font-semibold text-text-primary/85 truncate">{home}</p>
        <p className="text-[14px] font-semibold text-text-primary/85 truncate">{away}</p>
      </div>
      {match.stadium && (
        <p className="mt-2 text-[12px] text-text-primary/35 truncate">{match.stadium}</p>
      )}
    </div>
  );
}

export function BracketTeaser({ matches }: { matches: WcBracketMatch[] }) {
  if (matches.length === 0) return null;

  const semis = matches.filter((m) => m.stage === "Semi-final");
  const final = matches.find((m) => m.stage === "Final");
  const third = matches.find((m) => m.stage === "Third place");

  return (
    <section>
      <div className="flex items-baseline justify-between mb-4">
        <p className="font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25">
          Knockouts
        </p>
        <Link
          href="/worldcup/bracket"
          className="text-[12px] font-semibold text-text-primary/40 hover:text-text-primary/70 transition-colors"
        >
          Full bracket →
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {semis.map((m) => (
          <TeaserMatch key={m.lens_wc_match_id} match={m} />
        ))}
        {third && <TeaserMatch match={third} />}
        {final && <TeaserMatch match={final} emphasis />}
      </div>
    </section>
  );
}
