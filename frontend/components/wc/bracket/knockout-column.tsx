import { MatchNode } from "./match-node";
import type { ZoomConfig } from "@/lib/wc/bracket/layout";
import type { KnockoutMatch } from "@/lib/wc/bracket/types";

/**
 * One knockout round as a vertical column. `justify-around` over a fixed
 * height H centres node `i` at H·(i+0.5)/n — the classic bracket alignment,
 * so each node sits at the midpoint of its two feeders in the prior round.
 * The canvas positions this column absolutely; here we just lay out the nodes
 * and float a small round-label header above them.
 */
export function KnockoutColumn({
  matches,
  cfg,
  label,
  finalRound,
}: {
  matches: KnockoutMatch[];
  cfg: ZoomConfig;
  label: string;
  finalRound?: boolean;
}) {
  return (
    <div className="relative flex h-full w-full flex-col justify-around">
      <span className="pointer-events-none absolute inset-x-0 -top-[26px] truncate text-center font-mono text-[10px] uppercase tracking-[2px] text-text-primary/25">
        {label}
      </span>
      {matches.map((m) => (
        <MatchNode key={m.matchId} match={m} cfg={cfg} emphasis={finalRound} />
      ))}
    </div>
  );
}
