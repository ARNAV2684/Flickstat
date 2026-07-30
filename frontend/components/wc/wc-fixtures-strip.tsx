import Image from "next/image";
import Link from "next/link";
import { wcMatchHref, WC_THEME } from "@/lib/constants/wc";
import { KickoffTime } from "./kickoff-time";
import type { WcFixtureRow } from "@/types/wc";

/**
 * The hub's "living dashboard" header strip — the closest upcoming fixtures
 * (mirrors the EPL components/home/fixtures-section.tsx layout). Saves the
 * old two-click trip through a group page. Rows open the standalone match
 * page. Recent Results was dropped post-tournament — with the Final long
 * since played, "recent results" had nothing left to say that the hero
 * banner + champion toast don't already cover.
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

function FixtureRow({ m }: { m: WcFixtureRow }) {
  return (
    <Link href={wcMatchHref(m.match_no)} className="block">
      <div className="py-2.5 px-3 rounded-xl hover:bg-text-primary/[0.02] transition-colors">
        {/* Line 1: kickoff date/time. On its own row so the matchup below
            gets the full width and the team names stop truncating. */}
        <KickoffTime
          iso={m.kickoff_utc}
          compact
          className="font-mono text-[10px] text-text-primary/30 whitespace-nowrap"
        />

        {/* Line 2: the matchup, spanning the full row width */}
        <div className="mt-1.5 flex items-center gap-2">
          {/* Home */}
          <div className="flex-1 flex items-center justify-end gap-1.5 min-w-0">
            <span className="text-[13px] font-semibold truncate text-text-primary/70">
              {sideName(m.home_country, m.home_slot_label)}
            </span>
            <Badge url={m.home_badge} colour={m.home_colour} />
          </div>

          {/* vs */}
          <div className="font-mono text-[13px] font-black text-center shrink-0 tracking-wider whitespace-nowrap w-[52px]">
            <span className="text-text-primary/30 uppercase">vs</span>
          </div>

          {/* Away */}
          <div className="flex-1 flex items-center gap-1.5 min-w-0">
            <Badge url={m.away_badge} colour={m.away_colour} />
            <span className="text-[13px] font-semibold truncate text-text-primary/70">
              {sideName(m.away_country, m.away_slot_label)}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

function Panel({ label, rows }: { label: string; rows: WcFixtureRow[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative">
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />
      <div className="px-4 pt-4 pb-1 relative">
        <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25 mb-0.5">
          {label}
        </p>
      </div>
      <div className="px-1 pb-2 relative">
        {rows.map((m) => (
          <FixtureRow key={m.match_no} m={m} />
        ))}
      </div>
      <div className="h-[1px] bg-gradient-to-r from-transparent via-text-primary/[0.04] to-transparent" />
    </div>
  );
}

const TWO_COL = "lg:grid lg:grid-cols-2 lg:gap-6 space-y-8 lg:space-y-0";

export function WcFixturesStrip({ upcoming }: { upcoming: WcFixtureRow[] }) {
  if (upcoming.length === 0) return null;

  // Fill BOTH columns with upcoming fixtures, split chronologically, so the
  // right side isn't dead space.
  if (upcoming.length > 5) {
    const half = Math.ceil(upcoming.length / 2);
    return (
      <section className={TWO_COL}>
        <Panel label="Upcoming Fixtures" rows={upcoming.slice(0, half)} />
        <Panel label="Later Fixtures" rows={upcoming.slice(half)} />
      </section>
    );
  }

  // Few fixtures → a single centered, width-capped column.
  return (
    <section className="lg:max-w-2xl lg:mx-auto">
      <Panel label="Upcoming Fixtures" rows={upcoming} />
    </section>
  );
}
