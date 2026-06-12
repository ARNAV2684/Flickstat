import { getWcPlayerTournamentStats } from "@/lib/queries/wc/player-analysis";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { WC_THEME } from "@/lib/constants/wc";
import type { WcPlayerProfile } from "@/types/wc";

/**
 * Tournament key-stats strip for the WC player page — the WC analogue of the
 * EPL KeyStatsStrip, driven by this player's BSD per-match stats aggregated
 * across the World Cup (absolute totals, meaningful from game one). Carries a
 * light WC "spark" (FIFA mark + gold/blue + nation-accent glow) so it reads
 * clearly as World-Cup-only stats. Responsive 3→4→6 column grid for mobile.
 * Server-rendered, tagged `wc-player`; renders nothing until the player plays.
 */

const NEUTRAL = WC_THEME.neutralAccent;

interface Cell {
  label: string;
  value: string;
  accent?: boolean;
}

export async function WcTournamentStats({ player }: { player: WcPlayerProfile }) {
  const s = await getWcPlayerTournamentStats(player.lens_wc_player_id);
  if (!s) return null;

  const accent = lightenIfVisible(player.nation?.colour_primary ?? NEUTRAL);
  const f1 = (n: number) => n.toFixed(1);

  const cells: Cell[] = [
    { label: "Apps", value: String(s.apps) },
    { label: "Mins", value: String(s.minutes) },
    { label: "Goals", value: String(s.goals), accent: true },
    { label: "Assists", value: String(s.assists), accent: true },
    { label: "xG", value: f1(s.xg) },
    { label: "xA", value: f1(s.xa) },
    { label: "Shots", value: String(s.shots) },
    { label: "Key Passes", value: String(s.key_passes) },
    { label: "Pass %", value: `${s.pass_accuracy}%` },
    { label: "Tackles", value: String(s.tackles) },
    { label: "Intercept.", value: String(s.interceptions) },
    ...(s.rating != null ? [{ label: "Rating", value: s.rating.toFixed(2), accent: true }] : []),
  ];

  return (
    <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/[0.07] bg-white/[0.018] p-4 md:p-5">
      {/* WC spark: gold + nation-accent radial wash (top corners), like the hub shell */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            `radial-gradient(ellipse 55% 90% at 100% 0%, ${accent}24, transparent 55%),` +
            `radial-gradient(ellipse 50% 80% at 0% 0%, ${WC_THEME.gold}1a, transparent 55%)`,
        }}
      />
      {/* Faint FIFA trophy mark in the corner */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/2026_FIFA_World_Cup.svg"
        alt=""
        className="pointer-events-none absolute -right-4 -top-5 h-20 w-auto opacity-[0.06] mix-blend-lighten"
      />
      {/* Gold hairline accent */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${WC_THEME.gold}66, transparent)` }}
      />

      <div className="relative">
        <div className="mb-4 flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/2026_FIFA_World_Cup.svg" alt="" className="h-4 w-auto opacity-90" />
          <span
            className="font-mono text-[10px] font-bold uppercase tracking-[2.5px]"
            style={{ color: WC_THEME.gold }}
          >
            World Cup 2026
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wide text-white/25">
            · {player.nation?.country_name ?? "Tournament"}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-6">
          {cells.map((c) => (
            <div key={c.label}>
              <div
                className="font-mono text-[19px] md:text-[20px] font-bold leading-none tabular-nums"
                style={{ color: c.accent ? WC_THEME.gold : "rgba(255,255,255,0.92)" }}
              >
                {c.value}
              </div>
              <div className="mt-1.5 font-mono text-[9.5px] md:text-[10px] uppercase tracking-wide text-white/35">
                {c.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
