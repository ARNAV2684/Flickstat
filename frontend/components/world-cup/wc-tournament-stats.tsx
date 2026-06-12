import { getWcPlayerTournamentStats } from "@/lib/queries/wc/player-analysis";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import type { WcPlayerProfile } from "@/types/wc";

/**
 * Tournament key-stats strip for the WC player page — the WC analogue of the
 * EPL KeyStatsStrip, but driven by this player's BSD per-match stats aggregated
 * across the World Cup (absolute totals, meaningful from game one). Rendered
 * server-side, tagged `wc-player`, so it refreshes each pipeline run. Renders
 * nothing until the player has played.
 */

const NEUTRAL = "#9ca3af";

interface Cell {
  label: string;
  value: string;
  accent?: boolean;
}

export async function WcTournamentStats({ player }: { player: WcPlayerProfile }) {
  const s = await getWcPlayerTournamentStats(player.lens_wc_player_id);
  if (!s) return null;

  const colour = lightenIfVisible(player.nation?.colour_primary ?? NEUTRAL);
  const f1 = (n: number) => n.toFixed(1);

  const cells: Cell[] = [
    { label: "Apps", value: String(s.apps) },
    { label: "Mins", value: String(s.minutes) },
    { label: "Goals", value: String(s.goals), accent: true },
    { label: "Assists", value: String(s.assists) },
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
    <section className="rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-4">
      <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35">
        World Cup 2026
      </p>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {cells.map((c) => (
          <div key={c.label} className="min-w-[58px]">
            <div
              className="font-mono text-[20px] font-bold leading-none tabular-nums"
              style={{ color: c.accent ? colour : "rgba(255,255,255,0.9)" }}
            >
              {c.value}
            </div>
            <div className="mt-1 font-mono text-[10px] uppercase tracking-wide text-white/35">
              {c.label}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
