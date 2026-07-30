import Image from "next/image";
import Link from "next/link";
import { wcPlayerHref, WC_THEME } from "@/lib/constants/wc";
import type { WcScorerRow } from "@/types/wc";

/**
 * Golden Boot race for the WC hub — top scorers in a compact leaderboard with
 * an inline bar relative to the leader and assists as the secondary stat
 * (mirrors the EPL components/home/golden-boot-race.tsx). Empty until the live
 * pipeline lands wc_raw_bsd_player_stats, so it renders nothing pre-data.
 */

const TOP_N = 5;

export function WcTopScorers({ scorers }: { scorers: WcScorerRow[] }) {
  const top = scorers.slice(0, TOP_N);
  if (top.length === 0) return null;

  const maxGoals = top[0].goals || 1;

  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25 mb-3">
        Golden Boot Race
      </p>

      {/* Ordered list — rank is semantically meaningful (this is the Golden
          Boot standings, not an arbitrary card grid), so crawlers/LLM
          retrieval can read "position N" directly from markup instead of
          inferring it from visual order. */}
      <ol className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
        {top.map((p, i) => {
          const colour = p.nation_colour ?? WC_THEME.neutralAccent;
          const pct = maxGoals > 0 ? (p.goals / maxGoals) * 100 : 0;
          const inner = (
            <div
              className="relative px-3 py-2.5 transition-colors hover:bg-text-primary/[0.02]"
              style={
                i === 0
                  ? { background: `linear-gradient(90deg, ${colour}0c, transparent 50%)` }
                  : undefined
              }
            >
              <div className="flex items-center gap-2.5">
                <span className="w-4 font-mono text-[10px] font-bold text-text-primary/25 text-center shrink-0">
                  {i + 1}
                </span>

                {/* Photo */}
                <div className="relative w-8 h-8 rounded-md overflow-hidden bg-text-primary/[0.03] border border-text-primary/[0.04] shrink-0">
                  {p.photo_url ? (
                    <Image src={p.photo_url} alt={p.full_name} fill sizes="32px" className="object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-text-primary/15 text-sm font-bold">
                      {p.full_name.charAt(0)}
                    </div>
                  )}
                </div>

                {/* Name + nation */}
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-semibold text-text-primary/75 truncate">{p.full_name}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {p.nation_badge && (
                      <Image src={p.nation_badge} alt="" width={12} height={12} className="object-contain" />
                    )}
                    <span className="text-[10px] text-text-primary/25 truncate">{p.country_name}</span>
                  </div>
                </div>

                {/* Goals + assists */}
                <div className="text-right shrink-0">
                  <p className="font-mono text-[16px] font-black text-text-primary/80 leading-none">{p.goals}</p>
                  <p className="font-mono text-[10px] text-text-primary/20 mt-0.5">{p.assists} ast</p>
                </div>
              </div>

              <div className="mt-1.5 ml-[26px] h-[3px] rounded-full bg-text-primary/[0.04] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${colour}88, ${colour}44)` }}
                />
              </div>
            </div>
          );

          return (
            <li key={p.lens_wc_player_id}>
              {p.slug ? (
                <Link href={wcPlayerHref(p.slug)} className="block">
                  {inner}
                </Link>
              ) : (
                inner
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
