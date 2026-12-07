import Link from "next/link";
import { TIER_COLOUR, type GradeTier } from "@/lib/utils/wc/grades";
import type { GradeTierGroup } from "@/lib/queries/grades";
import { LeagueTick, LeagueRule } from "@/components/home/league-accent";

/**
 * Season tier list, built from Flickstat Grades.
 *
 * A tier list is a familiar shape — rows of names banded by quality — and it
 * earns its place here because the grade already produces bands. The tiers
 * are not invented for this component: they're the same thresholds
 * (tierFor()) the player page badges with, so a name in the Elite row here
 * carries an Elite badge on its own page.
 *
 * Deliberately NOT ranked within a row. A tier list says "these belong
 * together"; ordering inside the band would imply a precision the grade
 * doesn't have, since a 91 and a 93 are well inside the noise of a
 * percentile blend. Between bands the difference is real; within one it
 * mostly isn't.
 *
 * Server component — no interaction, so no client bundle.
 */

/** Short band letter, the tier-list idiom. */
const TIER_LETTER: Record<GradeTier, string> = {
  Elite: "S",
  Excellent: "A",
  Strong: "B",
  Solid: "C",
  Contributor: "D",
};

interface Props {
  tiers: GradeTierGroup[];
  scopeLabel: string;
  /** Bands below this are dropped — the tail is hundreds of names and says little. */
  showTiers?: GradeTier[];
}

export function GradeTierList({
  tiers,
  scopeLabel,
  showTiers = ["Elite", "Excellent", "Strong"],
}: Props) {
  const visible = tiers.filter((t) => showTiers.includes(t.tier));
  if (visible.length === 0) return null;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 mb-3 px-0.5">
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25">
          <LeagueTick />
          Season Tiers
        </p>
        <p className="font-mono text-[11px] text-text-primary/20 truncate">
          {scopeLabel}
        </p>
      </div>
      <LeagueRule />

      <div className="space-y-1.5">
        {visible.map((row) => (
          <TierBand key={row.tier} row={row} />
        ))}
      </div>

      <p className="text-[12px] text-text-primary/25 mt-2.5 px-0.5 pb-12 leading-relaxed">
        Bands come from each player&apos;s overall grade. Names within a band
        aren&apos;t ranked — the gap between bands is meaningful, the gap inside
        one usually isn&apos;t.
      </p>
    </div>
  );
}

function TierBand({ row }: { row: GradeTierGroup }) {
  const colour = TIER_COLOUR[row.tier];

  return (
    <div
      className="flex items-stretch rounded-[var(--radius-card)] border border-text-primary/[0.04] overflow-hidden"
      style={{ background: `${colour}0a` }}
    >
      {/* Band letter */}
      <div
        className="w-12 shrink-0 flex flex-col items-center justify-center gap-0.5 py-3"
        style={{ background: `${colour}1a` }}
      >
        <span
          className="font-mono text-[18px] font-black leading-none"
          style={{ color: colour }}
        >
          {TIER_LETTER[row.tier]}
        </span>
        <span className="font-mono text-[11px] text-text-primary/30 tabular-nums">
          {row.players.length}
        </span>
      </div>

      {/* Names */}
      <div className="flex-1 min-w-0 flex flex-wrap gap-x-2 gap-y-1.5 items-center px-3 py-3">
        {row.players.map((p) => (
          <Link
            key={p.slug}
            href={`/player/${p.slug}`}
            className="text-[13px] font-semibold text-text-primary/70 hover:text-text-primary/95 transition-colors whitespace-nowrap"
          >
            {p.name}
          </Link>
        ))}
      </div>
    </div>
  );
}
