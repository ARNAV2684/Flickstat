import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import type { PlayerProfile } from "@/types/player";
import { formatMarketValue } from "@/lib/utils/stats";
import worldCupColors from "@/color";
import wcGroups from "@/lib/constants/wc/groups.json";
import { WcPlayerBadges } from "@/components/wc/wc-player-badges";
import { displayAge, displayHeight } from "@/lib/utils/player-bio";
import { lightenIfVisible } from "@/lib/utils/match-colors";

// Map of normalized nationality → team badge URL, built once from the WC
// groups data. Keyed by both normalized_name and a normalized country_name so
// lookups by player.nationality (e.g. "South Korea") resolve regardless of
// which spelling the player data uses.
const WC_BADGE_BY_COUNTRY: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const group of wcGroups.groups) {
    for (const team of group.teams) {
      if (!team.badge_url) continue;
      const keys = [team.normalized_name, team.country_name];
      for (const key of keys) {
        if (key) map[key.trim().toLowerCase()] = team.badge_url;
      }
    }
  }
  return map;
})();

function getWorldCupBadge(nationality: string | null | undefined) {
  const key = (nationality ?? "").trim().toLowerCase();
  return WC_BADGE_BY_COUNTRY[key] ?? null;
}

// function getNationalityFlag(nationality: string | null | undefined) {
//   const country = (nationality ?? "").trim().toLowerCase();

//   switch (country) {
//     case "england":
//       return (
//         <svg viewBox="0 0 5 3" className="w-full h-full object-cover">
//           <rect width="5" height="3" fill="#ffffff" />
//           <path d="M2 0h1v3H2zM0 1h5v1H0z" fill="#da291c" />
//         </svg>
//       );
//     case "france":
//       return (
//         <svg viewBox="0 0 3 2" className="w-full h-full object-cover">
//           <rect width="1" height="2" fill="#002654" />
//           <rect x="1" width="1" height="2" fill="#ffffff" />
//           <rect x="2" width="1" height="2" fill="#ed2939" />
//         </svg>
//       );
//     case "spain":
//       return (
//         <svg viewBox="0 0 3 2" className="w-full h-full object-cover">
//           <rect width="3" height="2" fill="#c60b1e" />
//           <rect y="0.5" width="3" height="1" fill="#ffc400" />
//         </svg>
//       );
//     case "argentina":
//       return (
//         <svg viewBox="0 0 3 2" className="w-full h-full object-cover">
//           <rect width="3" height="2" fill="#74acdf" />
//           <rect y="0.66" width="3" height="0.68" fill="#ffffff" />
//           <circle cx="1.5" cy="1" r="0.15" fill="#f6b40e" />
//         </svg>
//       );
//     default:
//       // Generic dummy country emblem (shield with gold globe)
//       return (
//         <svg viewBox="0 0 24 24" className="w-[80%] h-[80%] object-contain" fill="none">
//           <path
//             d="M12 2L3 5v6c0 5.5 4.5 10 9 11 4.5-1 9-5.5 9-11V5l-9-3z"
//             fill="#171717"
//             stroke="#d4af37"
//             strokeWidth="1.5"
//           />
//           <circle cx="12" cy="11" r="5" stroke="#d4af37" strokeWidth="1" strokeDasharray="2 1" />
//           <path d="M12 6v10M7 11h10" stroke="#d4af37" strokeWidth="1" />
//         </svg>
//       );
//   }
// }

export function PlayerHeader({
  player,
  isWorldCup,
}: {
  player: PlayerProfile;
  isWorldCup?: boolean;
}) {
  const countryKey = `world-cup-country-${(player.nationality ?? "").trim().toLowerCase()}`;
  const wcColors = worldCupColors as Record<string, string>;
  const worldCupColor = wcColors[countryKey] || wcColors["world-cup-neutral-green"] || "#3CAC3B";
  const colour = isWorldCup ? worldCupColor : (player.colour_primary ?? "#ffffff");


  if (isWorldCup) {
    return (
      <div className="relative z-0">
        {/* Living Glow Hidden Layer (Conic Gradient rotating continuously) */}
        <div
          className="absolute -inset-1.5 rounded-[var(--radius-card)] blur-2xl opacity-60 z-0"
          style={{
            background: 'conic-gradient(from var(--glow-border-angle), #3CAC3B, #2A398D, #E61D25, #3CAC3B)',
            animation: 'rotate-border-glow 8s linear infinite',
          }}
        />

        {/* Main Card (z-10 to mask the center of the rotating gradient) */}
        <div className="relative z-10 rounded-[var(--radius-card)] overflow-hidden p-5 pb-5 border border-white/10 bg-[#0a0a0a]">
          {/* Layer 1: Solid base */}
          <div className="absolute inset-0 pointer-events-none bg-[#0a0a0a]" />

          {/* Layer 2: Dark glass overlay */}
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-br from-[rgba(10,10,15,0.40)] via-[rgba(10,10,15,0.72)] to-[rgba(10,10,15,0.93)]" />

          {/* Layer 3: Frost sheen */}
          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_60%_80%_at_18%_0%,rgba(255,255,255,0.10)_0%,transparent_55%),linear-gradient(180deg,rgba(255,255,255,0.06)_0%,rgba(255,255,255,0.01)_30%,transparent_60%)]" />

          {/* Layer 4: Subtle grain for frosted feel */}
          <div className="absolute inset-0 pointer-events-none opacity-[0.04] mix-blend-overlay bg-[url('data:image/svg+xml,%3Csvg viewBox=\'0 0 200 200\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\' numOctaves=\'2\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\'/%3E%3C/svg%3E')] bg-repeat" />

          {/* Layer 5: Bottom tournament colour glow line */}
          <div className="absolute bottom-0 left-0 right-0 h-px pointer-events-none bg-gradient-to-r from-transparent via-world-cup-neutral-green/40 to-transparent" />

          {/* World Cup 2026 faint geometric pattern background */}
          <div className="absolute inset-0 pointer-events-none opacity-[0.08] bg-[radial-gradient(circle_at_10%_20%,rgba(0,104,54,0.4)_0%,transparent_45%),radial-gradient(circle_at_90%_80%,rgba(245,199,18,0.3)_0%,transparent_45%),url('data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'80\' height=\'80\' viewBox=\'0 0 80 80\'%3E%3Cg fill=\'%23ffffff\' fill-opacity=\'0.15\'%3E%3Cpath d=\'M0 0h40v40H0V0zm40 40h40v40H40V40zm0-40h20v20H40V0zM0 40h20v20H0V40zm60 0h20v20H60V40z\'/%3E%3Ccircle cx=\'10\' cy=\'70\' r=\'10\'/%3E%3Ccircle cx=\'70\' cy=\'10\' r=\'10\'/%3E%3Cpath d=\'M20 20L40 0v40L20 20zm40 40L80 40v40L60 60z\'/%3E%3C/g%3E%3C/svg%3E')] bg-[size:100%_100%,100%_100%,120px_120px]" />

          {/* World Cup logo in header card */}
          <div className="absolute top-4 right-4 w-12 md:w-14 h-auto pointer-events-none opacity-[0.25] mix-blend-screen">
            <img
              src="/2026_FIFA_World_Cup.svg"
              alt="FIFA World Cup 2026"
              className="w-full h-auto"
            />
          </div>

          {/* ─── Content ─── */}
          <div className="relative flex items-start gap-4">
            {/* Player photo */}
            <div className="relative shrink-0">
              {player.cutout_url || player.photo_url ? (
                <Image
                  src={player.cutout_url ?? player.photo_url!}
                  alt={player.name}
                  width={80}
                  height={80}
                  className="w-20 h-20 rounded-full object-cover bg-white/[0.04] border-2 border-white/20 shadow-[0_0_20px_rgba(255,255,255,)]"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-white/[0.04] border-2 border-white/20 flex items-center justify-center text-white/40 text-2xl shadow-[0_0_20px_rgba(255,255,255,0.15)]">
                  {player.name.charAt(0)}
                </div>
              )}
              {(() => {
                const badge = getWorldCupBadge(player.nationality);
                if (!badge) return null;
                return (
                  <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full overflow-hidden border border-white/20 bg-neutral-900 shadow-md flex items-center justify-center">
                    <Image
                      src={badge}
                      alt={player.nationality ?? ""}
                      width={28}
                      height={28}
                      className="w-full h-full object-contain p-0.5"
                    />
                  </div>
                );
              })()}
            </div>

            {/* Name + meta */}
            <div className="flex-1 min-w-0">
              <h1 className="text-[26px] font-bold text-white truncate leading-tight">
                {player.name}
              </h1>
              {/* WC UX: nation is the prominent line, club drops to the meta
                  line below (the interchange vs. the club-first EPL header). */}
              <p className="text-white/60 text-sm mt-1">
                {player.nationality ?? player.team_name}
                {player.position ? ` · ${player.position}` : ""}
              </p>

              {/* Meta line — club, age, height, market value inline */}
              <p className="text-[13px] text-white/45 mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                {player.team_name && <span>{player.team_name}</span>}
                {displayAge(player) != null && (
                  <>
                    <span className="text-white/20">·</span>
                    <span>{displayAge(player)} yrs</span>
                  </>
                )}
                {displayHeight(player) && (
                  <>
                    <span className="text-white/20">·</span>
                    <span>{displayHeight(player)}</span>
                  </>
                )}
                {player.market_value_tm && (
                  <>
                    <span className="text-white/20">·</span>
                    <span className="font-semibold tabular-nums text-world-cup-neutral-green">
                      {formatMarketValue(player.market_value_tm)}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
          <Suspense fallback={null}>
            <WcPlayerBadges player={player} />
          </Suspense>
        </div>
      </div>
    );
  }

  const photo = player.cutout_url ?? player.photo_url;

  // Club header — "floodlight portrait". The cutout used to sit in an 80px
  // disc tinted 4% white, which did nothing for it: a blue kit on a blue card
  // simply disappeared. Here the player gets a full-height column on a
  // NEUTRAL backdrop — the card's team colour is kept out from directly
  // behind him — so the kit is separated by brightness rather than hue. The
  // team colour comes back only as a faint glow behind the silhouette.
  //
  // Lifted for the glow: a near-black primary (Newcastle) would otherwise
  // glow black on a dark backdrop, which is no glow at all.
  const glow = lightenIfVisible(colour);
  return (
    <div
      className="relative grid min-h-[156px] grid-cols-[124px_minmax(0,1fr)] overflow-hidden rounded-[var(--radius-card)] sm:grid-cols-[168px_minmax(0,1fr)]"
      style={{
        border: `1px solid ${colour}28`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.06), 0 4px 32px ${colour}20`,
      }}
    >
      {/* ─── Layer 1: Solid team-colour base ─── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: colour }}
      />

      {/* ─── Layer 2: Dark glass overlay ───
          Darker at the left than it was (0.55, not 0.40): the floodlight now
          does the lifting behind the player, so the card itself can sit back. */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(110deg,
            rgba(10,10,15,0.55) 0%,
            rgba(10,10,15,0.78) 28%,
            rgba(10,10,15,0.90) 55%,
            rgba(10,10,15,0.94) 100%
          )`,
        }}
      />

      {/* ─── Layer 3: Subtle grain for frosted feel ─── */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.04] mix-blend-overlay"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
        }}
      />

      {/* ─── Layer 4: Bottom team colour glow line ─── */}
      <div
        className="absolute bottom-0 left-0 right-0 h-px pointer-events-none"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${colour}80 50%, transparent 100%)`,
        }}
      />

      {/* ─── Portrait column ─── */}
      <div className="relative overflow-hidden">
        {/* Neutral backdrop. Covers the team-colour wash for the whole
            column, so what sits directly behind the player is a desaturated
            grey whatever the club. Deliberately not faded into the card: a
            fade let the team colour back in down one side of the player. */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: "linear-gradient(180deg, #303134 0%, #1f2022 55%, #151617 100%)" }}
        />
        {photo ? (
          // A stage the height of the card at rest, pinned to the bottom. The
          // glow and the cutout share it, so when a long name wraps and the
          // card grows, the glow stays on the player instead of drifting up
          // the taller column to light nothing.
          <div className="absolute inset-x-0 bottom-0 h-[156px]">
            {/* Team-colour glow behind the silhouette — soft and low, a hint
                of the club rather than a wash. Centred a little above the
                middle, where head and shoulders land. */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(ellipse 66% 62% at 50% 44%, ${glow}66 0%, ${glow}2e 46%, ${glow}00 78%)`,
              }}
            />
            {/* Anchored to the bottom edge so the shoulders run off the card
                rather than floating in the column. */}
            <div
              className="absolute inset-x-0 bottom-0 top-2.5 sm:inset-x-2"
              // The first shadow is the glow proper: it follows the cutout's
              // alpha edge, so it hugs the silhouette rather than a box.
              style={{
                filter: `drop-shadow(0 0 14px ${glow}4d) drop-shadow(0 8px 16px rgba(0,0,0,0.45))`,
              }}
            >
              <Image
                src={photo}
                alt={player.name}
                fill
                sizes="(min-width: 640px) 168px, 124px"
                // The largest image above the fold on a phone.
                loading="eager"
                fetchPriority="high"
                className="object-contain object-bottom"
              />
            </div>
          </div>
        ) : (
          // No photo is normal, not an error. No glow either — there is
          // nothing for it to sit behind.
          <div className="absolute inset-0 flex items-center justify-center text-[56px] font-extrabold text-white/25">
            {player.name.charAt(0)}
          </div>
        )}
        {/* Seats the portrait into the card's bottom edge. */}
        <div
          className="absolute inset-x-0 bottom-0 h-7 pointer-events-none"
          style={{ background: "linear-gradient(0deg, rgba(10,10,15,0.55), transparent)" }}
        />
      </div>

      {/* ─── Name + meta ─── */}
      <div className="relative flex min-w-0 flex-col justify-center border-l border-white/[0.06] px-4 py-[18px] sm:px-6 sm:py-[22px]">
        {/* Club eyebrow — crest and name, above the player's own. */}
        {player.team_name && (
          <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[12px] font-bold uppercase tracking-[1.5px] text-white/35 sm:mb-2 sm:gap-2 sm:text-[16px] sm:tracking-[2px]">
            {player.badge_url && (
              <Image
                src={player.badge_url}
                alt=""
                width={24}
                height={24}
                className="h-[18px] w-[18px] shrink-0 object-contain sm:h-[24px] sm:w-[24px]"
              />
            )}
            {player.team_slug ? (
              <Link
                href={`/team/${player.team_slug}`}
                className="min-w-0 transition-colors hover:text-white/70"
              >
                {player.team_name}
              </Link>
            ) : (
              <span className="min-w-0">{player.team_name}</span>
            )}
          </p>
        )}

        {/* Phone sizes sit a step below desktop: the text column is only
            ~200px wide beside the 124px portrait, and desktop sizes wrapped
            the eyebrow, the name and the meta line all at once. */}
        <h1 className="text-[24px] font-extrabold leading-[1.1] tracking-[-0.01em] text-white sm:text-[30px]">
          {player.name}
        </h1>
        {player.position && (
          <p className="mt-1 text-[14px] text-white/60 sm:mt-1.5">
            {player.position}
          </p>
        )}

        {/* Meta line — nationality, age, height, market value inline */}
        <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-white/45 sm:mt-2.5 sm:text-[16px]">
          {player.nationality && <span>{player.nationality}</span>}
          {displayAge(player) != null && (
            <>
              <span className="text-white/20">·</span>
              <span>{displayAge(player)} yrs</span>
            </>
          )}
          {displayHeight(player) && (
            <>
              <span className="text-white/20">·</span>
              <span>{displayHeight(player)}</span>
            </>
          )}
          {player.market_value_tm && (
            <>
              <span className="text-white/20">·</span>
              {/* Mixed towards white so a dark club colour (Newcastle's
                  near-black) still reads on the dark glass. */}
              <span
                className="font-bold tabular-nums"
                style={{ color: `color-mix(in oklch, ${colour} 55%, white)` }}
              >
                {formatMarketValue(player.market_value_tm)}
              </span>
            </>
          )}
        </p>

        <Suspense fallback={null}>
          <WcPlayerBadges player={player} />
        </Suspense>
      </div>
    </div>
  );
}
