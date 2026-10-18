import Image from "next/image";
import {
  VARIANT_CONFIG,
  getStats,
  getHeroViz,
  formatMatchContext,
  type StatCardVariant,
} from "./stat-card";
import type { BentoCardData } from "./weekly-performers-bento";
import { lightenIfVisible } from "@/lib/utils/match-colors";

/**
 * One slide of <TopperMostMobile>, the phone layout of "This Week's Top
 * Performers".
 *
 * Deliberately not a client component: it renders on the server inside the
 * client carousel's slot, so the hero viz ships as SVG markup rather than as
 * the shots / passes / events arrays it is drawn from.
 *
 * Numbers and viz come from the same getStats / getHeroViz the bento and
 * <StatCard> use, so a phone and a desktop can never disagree about a
 * player's week. Only the arrangement differs: the bento shrinks the viz to
 * fit five cards on one screen, while here one card has the full width, so
 * the viz leads and the stats sit underneath it in a ruled strip.
 */

/** What the hero viz is plotting, captioned on the viz panel so the thumb
 *  reads as a chart rather than decoration. */
const VIZ_CAPTION: Record<StatCardVariant, string> = {
  "golden-boot": "Shot map",
  "creative-king": "Key passes",
  "dribble-king": "Take-ons",
  "save-king": "Saves faced",
  "defensive-workhorse": "Defensive actions",
};

/** "Attacking King" out of "Attacking King · This Week": the carousel
 *  already says which week, once, in the section header. */
export function awardName(variant: StatCardVariant): string {
  return VARIANT_CONFIG[variant].tag.split(" · ")[0];
}

/** `colour` at `pct`% opacity. color-mix rather than a hex alpha suffix, so
 *  the fallback can be a theme token instead of a grey literal. */
function tint(colour: string, pct: number): string {
  return `color-mix(in srgb, ${colour} ${pct}%, transparent)`;
}

interface Props {
  card: BentoCardData;
  /** 0-based position in the carousel, shown as "01 / 05". */
  index: number;
  total: number;
}

export function TopperMostMobileCard({ card, index, total }: Props) {
  const { variant, player, viz } = card;
  const raw = player.colour_primary;
  // Washes take the raw club colour; anything that has to be READ (match
  // context, stat accent) is lifted first, so Newcastle's near-black does not
  // vanish on the dark card.
  const colour = raw ?? "var(--color-greys-700)";
  const ink = raw ? lightenIfVisible(raw) : "var(--color-greys-400)";
  const stats = getStats(variant, player);
  // The thumbs build colours by appending a hex alpha ("#rrggbb55"), so they
  // cannot take a CSS variable: this is greys-700's hex, the AGENTS.md
  // exception for code that cannot read a token.
  const hero = getHeroViz(variant, raw ?? "#474747", viz);
  const matchContext = formatMatchContext(player);
  const meta = [player.position, player.team_name].filter(Boolean).join(" · ");
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.02]">
      {/* Club wash, top-left only, so the stat strip stays on neutral ground. */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: `linear-gradient(150deg, ${tint(colour, 16)} 0%, transparent 52%)` }}
      />

      <div className="relative flex flex-1 flex-col gap-3.5 p-4">
        {/* ── Award + position in the set ── */}
        <header className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2 font-mono text-[12px] font-bold uppercase tracking-[1.8px] text-orange-500">
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-orange-500" />
            <span className="truncate">{awardName(variant)}</span>
          </p>
          <p className="shrink-0 font-mono text-[12px] tabular-nums text-text-primary/35">
            <span className="text-text-primary/70">{pad(index + 1)}</span> / {pad(total)}
          </p>
        </header>

        {/* ── Hero viz ── */}
        <figure className="relative overflow-hidden rounded-xl border border-text-primary/[0.06] bg-greys-950/40">
          <div className="relative w-full" style={{ aspectRatio: "360 / 220" }}>
            {hero}
          </div>
          <figcaption className="absolute left-2.5 top-2.5 rounded-md bg-greys-950/70 px-2 py-1 font-mono text-[11px] uppercase tracking-[1.2px] text-text-primary/55 backdrop-blur-sm">
            {VIZ_CAPTION[variant]}
          </figcaption>
        </figure>

        {/* ── Player ── */}
        <div className="flex items-center gap-3">
          <div
            className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-text-primary/[0.04]"
            style={{ boxShadow: `0 0 0 1px ${tint(colour, 45)}, 0 0 18px ${tint(colour, 22)}` }}
          >
            {player.photo_url ? (
              <Image src={player.photo_url} alt={player.name} fill sizes="48px" className="object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center font-mono text-[18px] font-black text-text-primary/50">
                {player.name.charAt(0)}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[18px] font-black leading-tight tracking-tight text-text-primary/95">
              {player.name}
            </p>
            {meta && <p className="truncate text-[12px] text-text-primary/45">{meta}</p>}
            {matchContext && (
              <p className="truncate text-[12px] font-medium" style={{ color: ink }}>
                {matchContext}
              </p>
            )}
          </div>
          {player.badge_url && (
            <Image src={player.badge_url} alt="" width={24} height={24} className="h-6 w-6 shrink-0 object-contain opacity-80" />
          )}
        </div>

        {/* ── Stat strip ──
            Equal ruled cells. The first stat is the one the award is ranked
            on, so it alone carries the club-colour rule and full-strength ink;
            the rest are supporting context. */}
        <dl
          className="mt-auto grid divide-x divide-text-primary/[0.06] overflow-hidden rounded-xl border border-text-primary/[0.06] bg-text-primary/[0.015]"
          style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}
        >
          {stats.map((s, i) => (
            <div key={s.label} className="relative flex flex-col-reverse gap-1.5 px-3 py-3">
              {i === 0 && (
                <span aria-hidden className="absolute inset-x-0 top-0 h-[2px]" style={{ background: ink }} />
              )}
              <dt className="truncate font-mono text-[11px] uppercase tracking-[1px] text-text-primary/40">
                {s.label}
              </dt>
              <dd
                className={`font-mono text-[26px] font-black leading-none tabular-nums ${
                  i === 0 ? "text-text-primary/95" : "text-text-primary/70"
                }`}
              >
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div
        aria-hidden
        className="h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${tint(colour, 40)}, transparent)` }}
      />
    </article>
  );
}
