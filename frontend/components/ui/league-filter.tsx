"use client";

/**
 * MOBILE ONLY NOW, AND ON ITS WAY OUT. Desktop switches league with the one
 * switcher at the top of the hub (components/home/league-switcher.tsx); every
 * section renders this `md:hidden` beside a <LeagueBadge>, only so phones keep
 * a league control until the floating league pill lands. Phase 4 of
 * HUB_LEAGUE_SWITCHER_PLAN.md deletes LeagueFilter and lib/home/league-scope.tsx
 * together. `ScopeNote` below stays.
 *
 * League filter — the single control used by every "comparative within a closed
 * set" section on the home page (Top Performers, Table, Form Guide, Golden Boot,
 * xG Performance, Season Scatter). One primitive, two presentations so it blends
 * into whichever section header it sits in:
 *
 *   variant="pills"    full league names, full-width row. For sections that own
 *                      the whole content column (Top Performers).
 *   variant="compact"  crests in a single segmented rail, sized to sit on the
 *                      section-header line. For the half-width grid sections
 *                      where full league names would wrap or scroll. It showed
 *                      two-letter codes ("PL", "LAL") until a badge proved
 *                      quicker to recognise and needs no learning.
 *
 * Design notes:
 * - The active state is carried by an accent tint + ring + weight bump, NOT by
 *   coloured label text. Several league accents (Serie A's #3B9BD6 especially)
 *   fall under 4.5:1 against the light-theme paper, and weight is a second,
 *   non-colour indicator. The accent still reads — as fill, ring and ripple.
 * - Colours are the accent hex over theme-aware ink tokens, so both themes work.
 * - Compact chips are 32px tall with a 44px effective tap area on mobile and
 *   tighten to the surrounding data density from md up.
 */

import type { LeagueId } from "@/lib/constants/leagues";
import { useLeagues, useLeagueScope } from "@/lib/home/league-scope";
import { RippleButton } from "@/components/ui/ripple-button";
import { cn } from "@/lib/utils";

/**
 * Crest size for the compact variant.
 *
 * The pills variant and the matches filter draw crests at 26px wide. This pill
 * is 32px tall on mobile and 24px on desktop, so 26px would overflow the
 * desktop one. 20px is the largest that clears it with breathing room.
 *
 * Height is scaled from each crest's own 26px height rather than fixed,
 * because the badges have different aspect ratios — Bundesliga's is far
 * flatter than Ligue 1's tall "1" — and a shared height would squash or
 * stretch them. Same reasoning as logoHeight in lib/constants/leagues.ts.
 */
const COMPACT_CREST_W = 20;

function compactCrestHeight(fullHeight: number): number {
  return Math.round((fullHeight * COMPACT_CREST_W) / 26);
}

interface Props {
  value: LeagueId;
  onChange: (id: LeagueId) => void;
  variant?: "pills" | "compact";
  /** Describes what is being filtered, for screen readers. */
  label: string;
  className?: string;
  /**
   * Pills only — render each league's 24×24 crest before its name. Off by
   * default so the five half-width sections (Table/Form/Golden Boot/xG/
   * Scatter) keep their plain text pills; Top Performers is the one section
   * that owns the full-width row and turns this on.
   */
  showLogo?: boolean;
}

export function LeagueFilter({
  value,
  onChange,
  variant = "pills",
  label,
  className,
  showLogo = false,
}: Props) {
  const leagues = useLeagues();
  /**
   * Marks the pill you just picked while its page is still loading. The active
   * pill already paints on the click frame (the provider sets its selection
   * optimistically), but on a slow switch nothing else on the page moves for a
   * moment, which reads as a dead click -- and the impulse to click again is
   * what surfaced the dropped-navigation race the provider now guards against.
   * A pulse on the pill you chose says the click landed.
   *
   * Outside a provider this is always false, so the standalone fallback path
   * described in useLeagueScope is unaffected.
   */
  const { isSwitching } = useLeagueScope();

  if (variant === "compact") {
    return (
      <div
        role="group"
        aria-label={label}
        data-slot="league-filter"
        className={cn(
          "flex shrink-0 items-center gap-0.5 rounded-full border border-text-primary/[0.05] bg-text-primary/[0.025] p-0.5",
          className,
        )}
      >
        {leagues.map((l) => {
          const active = l.id === value;
          return (
            <button
              key={l.id}
              type="button"
              aria-pressed={active}
              aria-label={l.name}
              title={l.name}
              onClick={() => onChange(l.id)}
              className={cn(
                // after:* extends the tap area to ~44px without changing layout
                "relative flex h-8 min-w-[40px] cursor-pointer items-center justify-center rounded-full px-2",
                "font-mono text-[10px] uppercase tracking-[1px] transition-colors duration-200",
                "after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-['']",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30",
                "md:h-6 md:min-w-0 md:px-2 md:after:-inset-y-2.5",
                active
                  ? "font-extrabold text-text-primary"
                  : "font-semibold text-text-primary/35 hover:text-text-primary/65 hover:bg-text-primary/[0.03]",
                active && isSwitching && "animate-pulse",
              )}
              style={
                active
                  ? {
                      backgroundColor: `${l.accent}24`,
                      boxShadow: `inset 0 0 0 1px ${l.accent}66`,
                    }
                  : undefined
              }
            >
              {l.logo ? (
                <>
                  {/* The crest rather than "PL" / "LAL". A badge is recognised
                      without being learned, and the two-letter codes were the
                      only place a league was still identified by an
                      abbreviation.

                      20px wide against the 26px used on the pills variant and
                      the matches filter: this pill is 24px tall on desktop, so
                      a full-size crest does not fit. Height scales with it so
                      each badge keeps its own aspect ratio — they are not
                      square, and a fixed box shrinks the flat ones to nothing.

                      Inactive crests dim and desaturate rather than disappear,
                      so the row still reads as a set of choices. */}
                  <img
                    src={l.logo}
                    alt=""
                    width={COMPACT_CREST_W}
                    height={compactCrestHeight(l.logoHeight)}
                    className={cn(
                      "shrink-0 object-contain transition-[opacity,filter] duration-200",
                      l.logoDark && "dark:hidden",
                    )}
                    style={{
                      width: COMPACT_CREST_W,
                      height: compactCrestHeight(l.logoHeight),
                      opacity: active ? 1 : 0.5,
                      filter: active ? "none" : "saturate(0.4)",
                    }}
                  />
                  {l.logoDark && (
                    <img
                      src={l.logoDark}
                      alt=""
                      width={COMPACT_CREST_W}
                      height={compactCrestHeight(l.logoHeight)}
                      className="hidden shrink-0 object-contain transition-[opacity,filter] duration-200 dark:block"
                      style={{
                        width: COMPACT_CREST_W,
                        height: compactCrestHeight(l.logoHeight),
                        opacity: active ? 1 : 0.5,
                        filter: active ? "none" : "saturate(0.4)",
                      }}
                    />
                  )}
                </>
              ) : (
                // A competition in the registry with no artwork yet still has
                // to be pickable, so it falls back to its short code.
                l.short
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={label}
      data-slot="league-filter"
      className={cn(
        "flex gap-2 overflow-x-auto hide-scrollbar px-4 -mx-4 pb-0.5 md:px-0 md:mx-0",
        className,
      )}
    >
      {leagues.map((l) => {
        const active = l.id === value;
        return (
          <RippleButton
            key={l.id}
            type="button"
            aria-pressed={active}
            aria-label={l.name}
            rippleColor={l.accent}
            duration="600ms"
            onClick={() => onChange(l.id)}
            className={cn(
              "shrink-0 h-10 inline-flex items-center gap-2.25 rounded-full border border-text-primary/5 bg-transparent px-4 text-[12px] whitespace-nowrap overflow-hidden",
              "[transition:all_300ms_ease] cursor-pointer",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30",
              active
                ? "font-extrabold text-text-primary"
                : "font-semibold text-text-secondary hover:text-text-primary hover:bg-text-primary/[0.04]",
              active && isSwitching && "animate-pulse",
            )}
            style={
              active
                ? {
                    backgroundColor: `${l.accent}1f`,
                    borderColor: `${l.accent}66`,
                  }
                : undefined
            }
          >
            <span className="inline-flex items-center gap-2.25">
              {showLogo && (
                <>
                  <img
                    src={l.logo}
                    alt=""
                    width={26}
                    height={l.logoHeight}
                    className={cn(
                      "shrink-0 object-contain transition-[opacity,filter] duration-300",
                      l.logoDark ? "dark:hidden" : "",
                    )}
                    style={{
                      width: 26,
                      height: l.logoHeight,
                      opacity: active ? 1 : 0.5,
                      filter: active ? "none" : "saturate(0.4)",
                    }}
                  />
                  {l.logoDark && (
                    <img
                      src={l.logoDark}
                      alt=""
                      width={26}
                      height={l.logoHeight}
                      className="shrink-0 object-contain transition-[opacity,filter] duration-300 hidden dark:block"
                      style={{
                        width: 26,
                        height: l.logoHeight,
                        opacity: active ? 1 : 0.5,
                        filter: active ? "none" : "saturate(0.4)",
                      }}
                    />
                  )}
                </>
              )}
              {l.name}
            </span>
          </RippleButton>
        );
      })}
    </div>
  );
}

/**
 * The small scope caption beside a filtered section's title -- the gameweek
 * window, the season label, whatever that section wants to qualify itself with.
 *
 * This used to render "Sample data" for any league without a real ingest,
 * because the filter offered leagues backed by a placeholder generator. That
 * generator is deleted and only leagues with real data are offered, so there is
 * no marker left to show: with nothing to say, it renders nothing.
 */
export function ScopeNote({
  liveLabel,
  className,
}: {
  /** Caption for this section, e.g. a gameweek window. Nothing renders without it. */
  liveLabel?: string | null;
  className?: string;
}) {
  const text = liveLabel;
  if (!text) return null;
  return (
    <p
      className={cn(
        "font-mono text-[10px] whitespace-nowrap text-text-primary/20",
        className,
      )}
    >
      {text}
    </p>
  );
}
