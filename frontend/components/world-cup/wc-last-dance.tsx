import Image from "next/image";
import Link from "next/link";
import { wcPlayerHref, WC_THEME } from "@/lib/constants/wc";
import type { WcLegendCard } from "@/types/wc";

/**
 * "The Icons" — the hub's lead player section. The household names
 * (Ronaldo, Messi, Modrić…) chasing one final World Cup, with the stats that
 * actually read as drama: which World Cup this is for them (6th!), age, caps,
 * goals, and their best run + marquee honour ("Champion 2022 · Golden Ball ×2").
 * Replaced the Young Guns / Star Power rails (unfamiliar names + a money stat
 * made a weak lead). Data: getWcLegends — the curated wc_player_history layer.
 */

function ordinal(n: number): string {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

function LegendCard({ p, lead }: { p: WcLegendCard; lead: boolean }) {
  const colour = p.nation_colour ?? WC_THEME.neutralAccent;

  const metaBits = [
    p.country_name,
    p.age != null ? `${p.age} yrs` : null,
    p.caps != null ? `${p.caps} caps` : null,
    p.goals ? `${p.goals} gls` : null,
  ].filter(Boolean);

  const inner = (
    <div
      className="relative h-full rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] px-4 py-3.5 transition-colors hover:bg-text-primary/[0.03] overflow-hidden"
      style={
        lead
          ? { background: `linear-gradient(110deg, ${colour}10, transparent 55%)` }
          : undefined
      }
    >
      <div className="flex items-center gap-3">
        {/* Photo */}
        <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-text-primary/[0.03] border border-text-primary/[0.05] shrink-0">
          {p.photo_url ? (
            <Image src={p.photo_url} alt={p.full_name} fill sizes="48px" className="object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-text-primary/15 text-lg font-bold">
              {p.full_name.charAt(0)}
            </div>
          )}
        </div>

        {/* Identity */}
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-text-primary/90 truncate">{p.full_name}</p>
          <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
            {p.nation_badge && (
              <Image src={p.nation_badge} alt="" width={13} height={13} className="object-contain shrink-0" />
            )}
            <span className="text-[11px] text-text-primary/30 truncate">{metaBits.join(" · ")}</span>
          </div>
        </div>

        {/* The last-dance stat: which World Cup this is for them */}
        <div className="text-right shrink-0 pl-1">
          <p
            className="font-mono text-[22px] font-black leading-none"
            style={{ color: WC_THEME.gold }}
          >
            {ordinal(p.tournament_no)}
          </p>
          <p className="font-mono text-[9px] uppercase tracking-[1.5px] text-text-primary/25 mt-1">
            World Cup
          </p>
        </div>
      </div>

      {/* The hook (marquee honour) gets its own full-width line — in the
          squeezed middle column it overflowed the card on narrow phones. */}
      {p.hook && (
        <p className="mt-2 text-[12px] leading-snug text-amber-200/70 line-clamp-2">
          {p.hook}
        </p>
      )}
    </div>
  );

  return p.slug ? (
    <Link href={wcPlayerHref(p.slug)} className="block h-full min-w-0">
      {inner}
    </Link>
  ) : (
    <div className="h-full min-w-0">{inner}</div>
  );
}

export function WcLastDance({ legends }: { legends: WcLegendCard[] }) {
  if (legends.length === 0) return null;

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-black tracking-tight text-text-primary">
            The Icons
          </h2>
          <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25 mt-1">
            legends chasing one final World Cup
          </p>
        </div>
      </div>

      <div className="grid gap-2.5 md:grid-cols-2">
        {legends.map((p, i) => (
          <LegendCard key={p.lens_wc_player_id} p={p} lead={i === 0} />
        ))}
      </div>
    </section>
  );
}
