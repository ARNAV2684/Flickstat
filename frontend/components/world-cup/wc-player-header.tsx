import Image from "next/image";
import Link from "next/link";
import { wcTeamHref } from "@/lib/constants/wc";
import { PlayerAge } from "./player-age";
import type { WcPlayerProfile } from "@/types/wc";

/**
 * WC player profile header. Works for every squad member (WC-native data) —
 * cutout/photo, name, clickable nation, and the key bio facts (position,
 * shirt, age, club, market value, international caps/goals). Themed with the
 * nation accent (already lightened-for-dark by the page).
 */

function formatValue(eur: number | null): string | null {
  if (eur == null) return null;
  if (eur >= 1_000_000)
    return `€${(eur / 1_000_000).toFixed(eur % 1_000_000 === 0 ? 0 : 1)}m`;
  if (eur >= 1_000) return `€${Math.round(eur / 1_000)}k`;
  return `€${eur}`;
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  // Tile on mobile (bordered, centered) for a tidy grid; plain label/value on
  // desktop (sm+) to keep the layout the desktop already nails.
  return (
    <div className="min-w-0 text-center sm:text-left rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 sm:border-0 sm:bg-transparent sm:rounded-none sm:px-0 sm:py-0">
      <p className="font-mono text-[11px] uppercase tracking-wide text-white/35">
        {label}
      </p>
      <p className="mt-0.5 text-[15px] sm:text-[14px] font-semibold text-white/90 truncate">
        {value}
      </p>
    </div>
  );
}

export function WcPlayerHeader({
  player,
  accent,
}: {
  player: WcPlayerProfile;
  accent: string;
}) {
  const img = player.cutout_url ?? player.photo_url;
  const value = formatValue(player.market_value_eur);

  const facts: { label: string; value: React.ReactNode }[] = [];
  if (player.position) facts.push({ label: "Position", value: player.position });
  if (player.shirt_number != null)
    facts.push({ label: "Shirt", value: `#${player.shirt_number}` });
  if (player.date_of_birth)
    facts.push({ label: "Age", value: <PlayerAge dob={player.date_of_birth} /> });
  if (player.club_team) facts.push({ label: "Club", value: player.club_team });
  if (value) facts.push({ label: "Market value", value });
  if (player.international_caps != null)
    facts.push({ label: "Caps", value: `${player.international_caps}` });
  if (player.international_goals != null)
    facts.push({ label: "Int'l goals", value: `${player.international_goals}` });

  return (
    <div
      className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/[0.07]"
      style={{
        background: `linear-gradient(135deg, ${accent}22, rgba(255,255,255,0.02) 55%)`,
      }}
    >
      <div className="flex flex-col sm:flex-row gap-5 p-5 md:p-6">
        {/* Photo */}
        <div className="shrink-0 mx-auto sm:mx-0">
          <div className="relative w-32 h-32 rounded-2xl overflow-hidden bg-white/[0.04] border border-white/[0.06]">
            {img ? (
              <Image
                src={img}
                alt={player.full_name}
                fill
                sizes="128px"
                className="object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-3xl font-black text-white/20">
                {player.full_name.charAt(0)}
              </div>
            )}
          </div>
        </div>

        {/* Identity + facts */}
        <div className="flex-1 min-w-0 text-center sm:text-left">
          <div className="flex items-center gap-2 justify-center sm:justify-start">
            {player.is_legend && (
              <span
                className="font-mono text-[11px] uppercase tracking-[1.5px] px-2 py-0.5 rounded-md"
                style={{ color: accent, background: `${accent}1f` }}
              >
                Legend
              </span>
            )}
            {player.overall_rating_ws != null && (
              <span className="font-mono text-[12px] text-white/45">
                Rating {player.overall_rating_ws.toFixed(2)}
              </span>
            )}
          </div>

          <h1 className="mt-1 text-2xl md:text-3xl font-black tracking-tight text-white">
            {player.full_name}
          </h1>

          {player.nation && (
            <Link
              href={wcTeamHref(player.nation.normalized_name)}
              className="mt-1.5 inline-flex items-center gap-2 text-[14px] text-white/70 hover:text-white transition-colors"
            >
              {player.nation.badge_url && (
                <Image
                  src={player.nation.badge_url}
                  alt=""
                  width={20}
                  height={20}
                  className="object-contain"
                />
              )}
              {player.nation.country_name}
            </Link>
          )}

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-x-5 sm:gap-y-3">
            {facts.map((f) => (
              <Fact key={f.label} label={f.label} value={f.value} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
