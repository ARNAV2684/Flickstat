import Image from "next/image";
import Link from "next/link";
import { wcPlayerHref, WC_THEME } from "@/lib/constants/wc";
import type { WcPlayerCard } from "@/types/wc";

/**
 * Compact player leaderboard rail used twice on the hub: "Young Guns to Watch"
 * (youngest squad members, right-stat = age) and "Star Power" (highest market
 * value, right-stat = value). Both are data-ready pre-tournament from the
 * squad data, so they anchor the hub before any match is played. Shares the
 * scorer row style (components/world-cup/wc-top-scorers.tsx).
 */

const TOP_N = 5;

function formatEur(v: number | null): string | null {
  if (v == null) return null;
  if (v >= 1_000_000) {
    const m = v / 1_000_000;
    return `€${m >= 100 ? Math.round(m) : Number(m.toFixed(1))}m`;
  }
  if (v >= 1_000) return `€${Math.round(v / 1_000)}k`;
  return `€${v}`;
}

function rightStat(p: WcPlayerCard, stat: "age" | "value"): { value: string; label: string } | null {
  if (stat === "age") {
    return p.age == null ? null : { value: `${p.age}`, label: "yrs" };
  }
  const v = formatEur(p.market_value_eur);
  return v == null ? null : { value: v, label: "value" };
}

export function WcPlayerRail({
  title,
  players,
  stat,
}: {
  title: string;
  players: WcPlayerCard[];
  stat: "age" | "value";
}) {
  const top = players.slice(0, TOP_N);
  if (top.length === 0) return null;

  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-white/25 mb-3">{title}</p>

      <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden">
        {top.map((p, i) => {
          const colour = p.nation_colour ?? WC_THEME.neutralAccent;
          const rs = rightStat(p, stat);
          const inner = (
            <div
              className="relative px-3 py-2.5 transition-colors hover:bg-white/[0.02]"
              style={
                i === 0
                  ? { background: `linear-gradient(90deg, ${colour}0c, transparent 50%)` }
                  : undefined
              }
            >
              <div className="flex items-center gap-2.5">
                <span className="w-4 font-mono text-[10px] font-bold text-white/25 text-center shrink-0">
                  {i + 1}
                </span>

                <div className="relative w-8 h-8 rounded-md overflow-hidden bg-white/[0.03] border border-white/[0.04] shrink-0">
                  {p.photo_url ? (
                    <Image src={p.photo_url} alt={p.full_name} fill sizes="32px" className="object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white/15 text-sm font-bold">
                      {p.full_name.charAt(0)}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-semibold text-white/75 truncate">{p.full_name}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {p.nation_badge && (
                      <Image src={p.nation_badge} alt="" width={12} height={12} className="object-contain" />
                    )}
                    <span className="text-[10px] text-white/25 truncate">
                      {p.country_name}
                      {p.pos ? ` · ${p.pos}` : ""}
                    </span>
                  </div>
                </div>

                {rs && (
                  <div className="text-right shrink-0">
                    <p className="font-mono text-[15px] font-black text-white/80 leading-none">{rs.value}</p>
                    <p className="font-mono text-[10px] text-white/20 mt-0.5">{rs.label}</p>
                  </div>
                )}
              </div>
            </div>
          );

          return p.slug ? (
            <Link key={p.lens_wc_player_id} href={wcPlayerHref(p.slug)} className="block">
              {inner}
            </Link>
          ) : (
            <div key={p.lens_wc_player_id}>{inner}</div>
          );
        })}
      </div>
    </div>
  );
}
