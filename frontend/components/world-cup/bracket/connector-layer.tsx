import { ROUND_SEQ, type ZoomConfig } from "@/lib/wc/bracket/layout";
import type { KnockoutMatch } from "@/lib/wc/bracket/types";

/**
 * Single SVG layer drawing the bracket's elbow connectors, behind the nodes.
 * Geometry is fully deterministic (same math as the canvas): in a round of
 * `n` nodes, node `i` is centred at H·(i+0.5)/n and fed by nodes 2i and 2i+1
 * of the previous round — whose midpoint is exactly node i's centre, so each
 * junction is a clean H-stub → V-join → H-stub elbow. Groups→R32 has no
 * connectors (R32 seeds come from group placeholders, not feeder matches).
 */
export function ConnectorLayer({
  cfg,
  width,
  height,
}: {
  matches: KnockoutMatch[];
  cfg: ZoomConfig;
  width: number;
  height: number;
}) {
  const H = height;
  const step = cfg.nodeWidth + cfg.colGap;
  const colRight = (ri: number) => ri * step + cfg.nodeWidth;
  const colLeft = (ri: number) => ri * step;
  const centerY = (n: number, i: number) => (H * (i + 0.5)) / n;

  const segments: string[] = [];

  // Target rounds are R16..Final (indices 1..last); each fed by the prior round.
  for (let rt = 1; rt < ROUND_SEQ.length; rt++) {
    const nt = ROUND_SEQ[rt].count;
    const nf = ROUND_SEQ[rt - 1].count; // = 2·nt
    const feederRight = colRight(rt - 1);
    const targetLeft = colLeft(rt);
    const midX = (feederRight + targetLeft) / 2;

    for (let i = 0; i < nt; i++) {
      const yA = centerY(nf, 2 * i);
      const yB = centerY(nf, 2 * i + 1);
      const yT = centerY(nt, i); // == (yA + yB) / 2

      segments.push(
        `M${feederRight} ${yA}H${midX}`, // top feeder stub
        `M${feederRight} ${yB}H${midX}`, // bottom feeder stub
        `M${midX} ${yA}V${yB}`, // vertical join
        `M${midX} ${yT}H${targetLeft}`, // stub into target
      );
    }
  }

  return (
    <svg
      className="pointer-events-none absolute inset-0"
      width={width}
      height={H}
      viewBox={`0 0 ${width} ${H}`}
      fill="none"
      aria-hidden
    >
      <path
        d={segments.join(" ")}
        stroke="rgba(var(--fs-ink-rgb),0.14)"
        strokeWidth={1}
      />
    </svg>
  );
}
