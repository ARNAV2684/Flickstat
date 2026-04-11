import Link from "next/link";
import type { PlayerProfile } from "@/types/player";
import { formatMarketValue } from "@/lib/utils/stats";

export function PlayerHeader({ player }: { player: PlayerProfile }) {
  const colour = player.colour_primary ?? "#ffffff";

  return (
    <div
      className="relative rounded-[var(--radius-card)] overflow-hidden p-5 pb-5"
      style={{
        border: `1px solid ${colour}28`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.06), 0 4px 32px ${colour}20, 0 0 60px ${colour}10`,
      }}
    >
      {/* ─── Layer 1: Solid team-colour base ─── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: colour }}
      />

      {/* ─── Layer 2: Dark glass overlay —
           lighter on the left (photo side, colour shows through)
           heavier on the right (text side, stays readable) ─── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(110deg,
            rgba(10,10,15,0.40) 0%,
            rgba(10,10,15,0.72) 28%,
            rgba(10,10,15,0.88) 55%,
            rgba(10,10,15,0.93) 100%
          )`,
        }}
      />

      {/* ─── Layer 3: Frost sheen — the "glass texture" ─── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 60% 80% at 18% 0%, rgba(255,255,255,0.10) 0%, transparent 55%),
            linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.01) 30%, transparent 60%)
          `,
        }}
      />

      {/* ─── Layer 4: Subtle grain for frosted feel ─── */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.04] mix-blend-overlay"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
        }}
      />

      {/* ─── Layer 5: Bottom team colour glow line ─── */}
      <div
        className="absolute bottom-0 left-0 right-0 h-px pointer-events-none"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${colour}80 50%, transparent 100%)`,
        }}
      />

      {/* ─── Content ─── */}
      <div className="relative flex items-start gap-4">
        {/* Player photo */}
        <div className="relative shrink-0">
          {player.cutout_url || player.photo_url ? (
            <img
              src={player.cutout_url ?? player.photo_url!}
              alt={player.name}
              className="w-20 h-20 rounded-full object-cover bg-white/[0.04] border-2"
              style={{
                borderColor: `${colour}50`,
                boxShadow: `0 0 20px ${colour}30`,
              }}
            />
          ) : (
            <div
              className="w-20 h-20 rounded-full bg-white/[0.04] border-2 flex items-center justify-center text-white/40 text-2xl"
              style={{
                borderColor: `${colour}50`,
                boxShadow: `0 0 20px ${colour}30`,
              }}
            >
              {player.name.charAt(0)}
            </div>
          )}
          {player.badge_url && (
            <img
              src={player.badge_url}
              alt={player.team_name ?? ""}
              className="absolute -bottom-1 -right-1 w-7 h-7"
            />
          )}
        </div>

        {/* Name + meta */}
        <div className="flex-1 min-w-0">
          <h1 className="text-[22px] font-bold text-white truncate leading-tight">
            {player.name}
          </h1>
          <p className="text-white/60 text-sm mt-1">
            {player.team_slug ? (
              <Link
                href={`/team/${player.team_slug}`}
                className="hover:text-white/85 transition-colors"
              >
                {player.team_name}
              </Link>
            ) : (
              player.team_name
            )}
            {player.position ? ` · ${player.position}` : ""}
          </p>

          {/* Meta line — nationality, age, height, market value inline */}
          <p className="text-[13px] text-white/45 mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            {player.nationality && <span>{player.nationality}</span>}
            {player.age_ws != null && (
              <>
                <span className="text-white/20">·</span>
                <span>{player.age_ws} yrs</span>
              </>
            )}
            {(player.height ?? player.height_ws) && (
              <>
                <span className="text-white/20">·</span>
                <span>{player.height ?? player.height_ws}</span>
              </>
            )}
            {player.market_value_tm && (
              <>
                <span className="text-white/20">·</span>
                <span
                  className="font-semibold tabular-nums"
                  style={{
                    color: colour,
                    textShadow: `0 0 12px ${colour}60`,
                  }}
                >
                  {formatMarketValue(player.market_value_tm)}
                </span>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
