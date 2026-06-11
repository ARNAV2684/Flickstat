import Image from "next/image";
import Link from "next/link";
import { wcPlayerHref, WC_THEME } from "@/lib/constants/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { StatCarousel } from "@/components/home/stat-carousel";
import type { WcHeroCard, WcHeroCategory } from "@/types/wc";

/**
 * Matchday Heroes — the EPL "stat cards on top" idea for the WC. Top performer
 * per category (scorer / creator / defender / keeper / top-rated), aggregated
 * tournament-to-date from wc_raw_bsd_player_stats (get_wc_matchday_heroes).
 *
 * Stat-led (not the EPL x/y shot/pass-map thumbs) — WC event-level data isn't
 * available pre-kickoff, so those map viz are a later enhancement. Renders
 * nothing until the first match's stats land, then appears automatically.
 */

const CATEGORY_TITLE: Record<WcHeroCategory, string> = {
  scorer: "Top Scorer",
  creator: "Top Creator",
  defender: "Defensive Rock",
  keeper: "Wall in Goal",
  rated: "Top Rated",
};

function formatStat(label: string, value: number): string {
  const n = Number(value);
  if (Number.isNaN(n)) return "—";
  return label === "Avg Rating" ? n.toFixed(2) : `${Math.round(n)}`;
}

function HeroCard({ card }: { card: WcHeroCard }) {
  const accent = lightenIfVisible(card.nation_colour ?? WC_THEME.neutralAccent);
  const body = (
    <div
      className="relative h-full overflow-hidden rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-5"
      style={{ background: `linear-gradient(135deg, ${accent}14, transparent 60%)` }}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-white/35">
            {CATEGORY_TITLE[card.category]}
          </p>
          <p className="mt-2 text-[18px] font-black text-white/90 truncate">{card.full_name}</p>
          <div className="mt-1 flex items-center gap-1.5">
            {card.nation_badge && (
              <Image src={card.nation_badge} alt="" width={14} height={14} className="object-contain" />
            )}
            <span className="text-[12px] text-white/40 truncate">
              {card.country_name}
              {card.pos ? ` · ${card.pos}` : ""}
            </span>
          </div>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="font-mono text-[34px] font-black leading-none" style={{ color: accent }}>
              {formatStat(card.stat_label, card.stat_value)}
            </span>
            <span className="font-mono text-[11px] uppercase tracking-wide text-white/35">
              {card.stat_label}
            </span>
          </div>
        </div>

        {/* Photo */}
        <div className="relative h-[88px] w-[88px] shrink-0 overflow-hidden rounded-xl border border-white/[0.05] bg-white/[0.03]">
          {card.photo_url ? (
            <Image src={card.photo_url} alt={card.full_name} fill sizes="88px" className="object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-2xl font-black text-white/15">
              {card.full_name.charAt(0)}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return card.slug ? (
    <Link href={wcPlayerHref(card.slug)} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

export function WcMatchdayHeroes({ heroes }: { heroes: WcHeroCard[] }) {
  if (heroes.length === 0) return null;

  return (
    <section>
      <p className="mb-3 px-0.5 font-mono text-[10px] uppercase tracking-[2.5px] text-white/25">
        Tournament Top Performers
      </p>
      <StatCarousel>
        {heroes.map((h) => (
          <HeroCard key={h.category} card={h} />
        ))}
      </StatCarousel>
    </section>
  );
}
