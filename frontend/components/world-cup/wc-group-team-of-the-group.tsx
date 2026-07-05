"use client";

import Link from "next/link";
import { Shareable } from "@/components/ui/shareable";
import { WcGroupLineupPlayer } from "@/lib/queries/wc/groups";

interface Props {
  groupLabel: string;
  players: WcGroupLineupPlayer[];
}

function getShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName.toUpperCase();

  const particles = ["van", "de", "der", "di", "von", "le", "da"];
  let lastIndex = parts.length - 1;
  for (let i = 0; i < parts.length - 1; i++) {
    if (particles.includes(parts[i].toLowerCase())) {
      lastIndex = i;
      break;
    }
  }

  const initials = parts.slice(0, lastIndex).map((p) => p.charAt(0).toUpperCase()).join(".");
  const lastName = parts.slice(lastIndex).join(" ");
  return initials ? `${initials}. ${lastName}`.toUpperCase() : lastName.toUpperCase();
}

export function WcGroupTeamOfTheGroup({ groupLabel, players }: Props) {
  if (!players || players.length === 0) return null;

  // Split into categories
  const gk = players.find((p) => p.pos_category === "GK");
  const defs = players.filter((p) => p.pos_category === "DEF");
  const mids = players.filter((p) => p.pos_category === "MID");
  const fwds = players.filter((p) => p.pos_category === "FWD");

  // Grid coordinates matching a portrait full-pitch layout from top (Forwards) to bottom (GK)
  const slots = [
    // Row 1: Forwards (2 players)
    { player: fwds[0], x: 35, y: 15 },
    { player: fwds[1], x: 65, y: 15 },
    // Row 2: Midfielders (4 players)
    { player: mids[0], x: 15, y: 39 },
    { player: mids[1], x: 38, y: 41 },
    { player: mids[2], x: 62, y: 41 },
    { player: mids[3], x: 85, y: 39 },
    // Row 3: Defenders (4 players)
    { player: defs[0], x: 15, y: 64 },
    { player: defs[1], x: 38, y: 66 },
    { player: defs[2], x: 62, y: 66 },
    { player: defs[3], x: 85, y: 64 },
    // Row 4: Goalkeeper (1 player)
    { player: gk,      x: 50, y: 88 },
  ].filter((s) => !!s.player);

  const W = 400;
  const H = 580;

  return (
    <section className="relative">
      <p className="mb-3 px-0.5 font-mono text-[12px] uppercase tracking-[2.5px] text-text-primary/25">
        Tournament Lineups
      </p>

      <Shareable
        filename={`flickstat-wc-group-${groupLabel.toLowerCase()}-lineup`}
        shareTitle={`Team of the Group - Group ${groupLabel} — FlickStat`}
        exportContext={
          <>
            <span>World Cup 2026</span>
            <span>·</span>
            <span>Group {groupLabel} Team of the Group</span>
          </>
        }
      >
        <div className="bg-[#0e0d0e]/60 border border-white/[0.06] rounded-[20px] overflow-hidden p-6 relative max-w-[480px] mx-auto shadow-2xl backdrop-blur-md">
          {/* Header */}
          <div className="text-center pb-4 relative z-10">
            <p className="text-green-500 font-bold uppercase tracking-[3px] text-[11px]">
              TEAM OF THE GROUP
            </p>
            <h2 className="text-white text-3xl font-black tracking-tight mt-0.5">
              GROUP {groupLabel}
            </h2>
            <p className="text-white/40 text-[9px] uppercase tracking-widest mt-1">
              2026 TOURNAMENT RATINGS
            </p>
          </div>

          {/* Pitch Area */}
          <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
            {/* SVG Pitch Markings */}
            <svg
              viewBox={`0 0 ${W} ${H}`}
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="absolute inset-0 w-full h-full z-0 opacity-80"
            >
              <defs>
                <radialGradient id="pitchGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#22c55e" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Pitch BG Glow */}
              <rect width={W} height={H} fill="url(#pitchGlow)" rx="14" />

              {/* Pitch Boundaries */}
              <rect
                x="12"
                y="12"
                width={W - 24}
                height={H - 24}
                rx="6"
                stroke="rgba(255, 255, 255, 0.05)"
                strokeWidth="1.2"
                fill="none"
              />

              {/* Center Line */}
              <line
                x1="12"
                y1={H / 2}
                x2={W - 12}
                y2={H / 2}
                stroke="rgba(255, 255, 255, 0.05)"
                strokeWidth="1.2"
              />

              {/* Center Circle */}
              <circle
                cx={W / 2}
                cy={H / 2}
                r="45"
                stroke="rgba(255, 255, 255, 0.05)"
                strokeWidth="1.2"
                fill="none"
              />
              <circle cx={W / 2} cy={H / 2} r="2" fill="rgba(255, 255, 255, 0.15)" />

              {/* Top Penalty Area */}
              <rect
                x="70"
                y="12"
                width={W - 140}
                height="80"
                stroke="rgba(255, 255, 255, 0.05)"
                strokeWidth="1"
                fill="none"
              />
              {/* Top Six-Yard Box */}
              <rect
                x="130"
                y="12"
                width={W - 260}
                height="30"
                stroke="rgba(255, 255, 255, 0.04)"
                strokeWidth="1"
                fill="none"
              />
              {/* Top Penalty Spot */}
              <circle cx={W / 2} cy="68" r="1.5" fill="rgba(255, 255, 255, 0.15)" />
              {/* Top Penalty Arc */}
              <path
                d={`M ${150},92 A 45,45 0 0,0 ${250},92`}
                stroke="rgba(255, 255, 255, 0.05)"
                strokeWidth="1"
                fill="none"
              />

              {/* Bottom Penalty Area */}
              <rect
                x="70"
                y={H - 92}
                width={W - 140}
                height="80"
                stroke="rgba(255, 255, 255, 0.05)"
                strokeWidth="1"
                fill="none"
              />
              {/* Bottom Six-Yard Box */}
              <rect
                x="130"
                y={H - 42}
                width={W - 260}
                height="30"
                stroke="rgba(255, 255, 255, 0.04)"
                strokeWidth="1"
                fill="none"
              />
              {/* Bottom Penalty Spot */}
              <circle cx={W / 2} cy={H - 68} r="1.5" fill="rgba(255, 255, 255, 0.15)" />
              {/* Bottom Penalty Arc */}
              <path
                d={`M ${150},${H - 92} A 45,45 0 0,1 ${250},${H - 92}`}
                stroke="rgba(255, 255, 255, 0.05)"
                strokeWidth="1"
                fill="none"
              />
            </svg>

            {/* Players */}
            {slots.map(({ player: p, x, y }, i) => {
              if (!p) return null;
              const playerHref = p.normalized_name ? `/worldcup/player/${p.normalized_name.replace(/ /g, "-")}` : null;
              const accentColor = p.colour_primary || "#22c55e";

              const content = (
                <div className="flex flex-col items-center">
                  {/* Team Emblem Shield */}
                  <div
                    className="w-12 h-12 flex items-center justify-center bg-[#090809] border border-white/10 rounded-full shadow-[0_4px_12px_rgba(0,0,0,0.6)] overflow-hidden transition-all hover:scale-105 active:scale-95 p-1.5"
                    style={{ borderBottomColor: accentColor }}
                  >
                    {p.badge_url ? (
                      <img
                        src={p.badge_url}
                        alt={p.country_name}
                        className="w-full h-full object-contain"
                        crossOrigin="anonymous"
                      />
                    ) : (
                      <span className="text-white/20 text-[10px] font-bold">
                        {p.country_name.slice(0, 3).toUpperCase()}
                      </span>
                    )}
                  </div>

                  {/* Player Name */}
                  <span
                    className="mt-1.5 text-[9px] font-bold text-white tracking-wider text-center uppercase whitespace-nowrap"
                    style={{ textShadow: "0 1.5px 3px rgba(0,0,0,0.9)" }}
                  >
                    {getShortName(p.full_name)}
                  </span>

                  {/* Rating Box */}
                  <div className="mt-0.5 bg-[#09150b] border border-green-500/35 px-1.5 py-0.5 rounded-[3px] text-[9px] font-black text-green-400 font-mono shadow-[0_2px_4px_rgba(0,0,0,0.5)]">
                    {p.rating ? Number(p.rating).toFixed(2) : "0.00"}
                  </div>
                </div>
              );

              const positionStyle = {
                left: `${x}%`,
                top: `${y}%`,
                transform: "translate(-50%, -50%)",
                opacity: 0,
                animation: `lineupPlayerFadeIn 0.5s ease-out ${i * 50}ms forwards`,
              };

              return playerHref ? (
                <Link
                  key={p.lens_wc_player_id}
                  href={playerHref}
                  className="absolute z-10"
                  data-lineup-player
                  style={positionStyle}
                >
                  {content}
                </Link>
              ) : (
                <div key={p.lens_wc_player_id} className="absolute z-10" data-lineup-player style={positionStyle}>
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      </Shareable>

      <style>{`
        @keyframes lineupPlayerFadeIn {
          from { opacity: 0; transform: translate(-50%, -50%) translateY(10px); }
          to   { opacity: 1; transform: translate(-50%, -50%) translateY(0); }
        }
        /* When capturing off-screen, disable animations and force full opacity/position */
        [data-shareable-offscreen] [data-lineup-player] {
          opacity: 1 !important;
          animation: none !important;
          transform: translate(-50%, -50%) translateY(0) !important;
        }
      `}</style>
    </section>
  );
}
