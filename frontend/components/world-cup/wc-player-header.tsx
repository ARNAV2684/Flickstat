import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { wcTeamHref } from "@/lib/constants/wc";
import { PlayerAge } from "./player-age";
import type { WcPlayerProfile } from "@/types/wc";
import { WcPlayerBadges } from "./wc-player-badges";

/**
 * WC player profile header — the compact "Flickstat" card look (photo + name +
 * meta line) carried over from the EPL player header, themed for the World Cup:
 * rotating tournament-colour glow border, dark-glass card, nation badge on the
 * photo, and the key bio inline (club · age · height · market value) plus a
 * small international caps/goals line. Works for every squad member.
 *
 * Age is rendered via the PlayerAge client component because the page is
 * statically prerendered (cacheComponents forbids new Date() server-side).
 */

function formatValue(eur: number | null): string | null {
  if (eur == null) return null;
  if (eur >= 1_000_000)
    return `€${(eur / 1_000_000).toFixed(eur % 1_000_000 === 0 ? 0 : 1)}m`;
  if (eur >= 1_000) return `€${Math.round(eur / 1_000)}k`;
  return `€${eur}`;
}

const Dot = () => <span className="text-white/20">·</span>;

export function WcPlayerHeader({
  player,
  accent,
}: {
  player: WcPlayerProfile;
  accent: string;
}) {
  const img = player.cutout_url ?? player.photo_url;
  const value = formatValue(player.market_value_eur);
  const height = player.height_tm ?? player.height_ws;

  return (
    <div className="relative z-0">
      {/* Rotating tournament-colour glow border */}
      <div
        className="absolute -inset-1.5 rounded-[var(--radius-card)] blur-2xl opacity-60 z-0"
        style={{
          background:
            "conic-gradient(from var(--glow-border-angle), #3CAC3B, #2A398D, #E61D25, #3CAC3B)",
          animation: "rotate-border-glow 8s linear infinite",
        }}
      />

      <div className="relative z-10 rounded-[var(--radius-card)] overflow-hidden p-5 border border-white/10 bg-[#0a0a0a]">
        {/* Dark-glass + frost layers */}
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-br from-[rgba(10,10,15,0.40)] via-[rgba(10,10,15,0.72)] to-[rgba(10,10,15,0.93)]" />
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_60%_80%_at_18%_0%,rgba(255,255,255,0.10)_0%,transparent_55%)]" />
        {/* Nation-accent wash */}
        <div
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            background: `radial-gradient(circle at 0% 0%, ${accent}33 0%, transparent 55%)`,
          }}
        />
        {/* Bottom glow line */}
        <div
          className="absolute bottom-0 left-0 right-0 h-px pointer-events-none"
          style={{
            background: `linear-gradient(90deg, transparent, ${accent}80, transparent)`,
          }}
        />

        {/* Content */}
        <div className="relative flex items-start gap-4">
          {/* Photo + nation badge */}
          <div className="relative shrink-0">
            <div
              className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-white/20 bg-white/[0.04]"
              style={{ boxShadow: `0 0 20px ${accent}40` }}
            >
              {img ? (
                <Image
                  src={img}
                  alt={player.full_name}
                  fill
                  sizes="80px"
                  className="object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-2xl font-black text-white/30">
                  {player.full_name.charAt(0)}
                </div>
              )}
            </div>
            {player.nation?.badge_url && (
              <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full overflow-hidden border border-white/20 bg-neutral-900 shadow-md flex items-center justify-center">
                <Image
                  src={player.nation.badge_url}
                  alt=""
                  width={24}
                  height={24}
                  className="object-contain p-0.5"
                />
              </span>
            )}
          </div>

          {/* Name + meta */}
          <div className="flex-1 min-w-0">
            {player.is_legend && (
              <span
                className="inline-block font-mono text-[10px] uppercase tracking-[1.5px] px-1.5 py-0.5 rounded-md mb-1"
                style={{ color: accent, background: `${accent}1f` }}
              >
                Legend
              </span>
            )}
            <h1 className="text-[26px] font-bold text-white leading-tight">
              {player.full_name}
            </h1>

            {/* Nation (clickable) · position */}
            <p className="text-white/60 text-sm mt-1">
              {player.nation ? (
                <Link
                  href={wcTeamHref(player.nation.normalized_name)}
                  className="hover:text-white/85 transition-colors"
                >
                  {player.nation.country_name}
                </Link>
              ) : (
                player.nationality
              )}
              {player.position ? ` · ${player.position}` : ""}
            </p>

            {/* Meta line — club · age · height · market value */}
            <p className="text-[13px] text-white/45 mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              {player.club_team && <span>{player.club_team}</span>}
              {player.date_of_birth && (
                <>
                  <Dot />
                  <span>
                    <PlayerAge dob={player.date_of_birth} /> yrs
                  </span>
                </>
              )}
              {height && (
                <>
                  <Dot />
                  <span>{height}</span>
                </>
              )}
              {value && (
                <>
                  <Dot />
                  <span className="font-semibold tabular-nums" style={{ color: accent }}>
                    {value}
                  </span>
                </>
              )}
            </p>

            {/* International caps + goals — small but legible */}
            {(player.international_caps != null ||
              player.international_goals != null) && (
              <p className="text-[13px] text-white/55 mt-2 flex items-center gap-x-2">
                {player.international_caps != null && (
                  <span>
                    <span className="font-bold text-white/90 tabular-nums">
                      {player.international_caps}
                    </span>{" "}
                    caps
                  </span>
                )}
                {player.international_goals != null && (
                  <>
                    <Dot />
                    <span>
                      <span className="font-bold text-white/90 tabular-nums">
                        {player.international_goals}
                      </span>{" "}
                      int&apos;l goals
                    </span>
                  </>
                )}
              </p>
            )}
          </div>
        </div>
        <Suspense fallback={null}>
          <WcPlayerBadges player={player} />
        </Suspense>
      </div>
    </div>
  );
}
