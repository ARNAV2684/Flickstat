import { BracketMatchCard } from "./bracket-match-card";
import type { BracketRound } from "@/lib/utils/wc-bracket";
import type { WcBracketNode } from "@/types/wc";

/**
 * Desktop two-sided bracket (lg+). Left half flows inward (R32→SF, elbows
 * open right), right half mirrors it (SF→R32, elbows open left), the Final
 * sits in the centre. Halving the tree this way keeps it ~8 rows tall
 * instead of 16, so cards aren't cramped and the page isn't endlessly long.
 *
 * Alignment: every column is justify-around at the same height, so round N
 * lands at the midpoint of its feeding pair (centers sit at H·(i+0.5)/n).
 * Connector elbows are positioned from each match's vertical center.
 */

const ROW = 78; // px per outer-round (R32) slot — sets half-tree height
const COL_W = 204; // px per round column — wide enough for full slot labels
const STUB = 14; // px horizontal connector length
const LINE = "rgba(255,255,255,0.12)";

function Cell({
  node,
  innerSide,
  isOuter,
  feeding,
  index,
  pairGap,
}: {
  node: WcBracketNode;
  innerSide: "left" | "right";
  isOuter: boolean;
  feeding: boolean;
  index: number;
  pairGap: number;
}) {
  const innerRight = innerSide === "right";
  const topOfPair = feeding && index % 2 === 0;
  const innerEdge = innerRight ? { right: 0 } : { left: 0 };
  const outerEdge = innerRight ? { left: 0 } : { right: 0 };

  return (
    <div
      className="relative flex items-center"
      style={{
        paddingRight: innerRight ? STUB : isOuter ? 0 : STUB,
        paddingLeft: innerRight ? (isOuter ? 0 : STUB) : STUB,
      }}
    >
      <div className="flex-1 min-w-0">
        <BracketMatchCard node={node} />
      </div>

      {/* horizontal stub toward the centre */}
      <span
        className="absolute top-1/2"
        style={{ ...innerEdge, width: STUB, borderTop: `1px solid ${LINE}` }}
      />
      {/* horizontal stub toward the outer neighbour */}
      {!isOuter && (
        <span
          className="absolute top-1/2"
          style={{ ...outerEdge, width: STUB, borderTop: `1px solid ${LINE}` }}
        />
      )}
      {/* vertical connector joining this match down to its pair sibling */}
      {topOfPair && (
        <span
          className="absolute"
          style={{
            ...innerEdge,
            top: "50%",
            height: pairGap,
            borderLeft: `1px solid ${LINE}`,
          }}
        />
      )}
    </div>
  );
}

function Column({
  round,
  innerSide,
  isOuter,
  height,
}: {
  round: BracketRound;
  innerSide: "left" | "right";
  isOuter: boolean;
  height: number;
}) {
  const n = round.matches.length;
  const feeding = n > 1;
  const pairGap = height / n;
  return (
    <div
      className="shrink-0 flex flex-col justify-around"
      style={{ width: COL_W, height }}
    >
      {round.matches.map((m, i) => (
        <Cell
          key={m.lens_wc_match_id}
          node={m}
          innerSide={innerSide}
          isOuter={isOuter}
          feeding={feeding}
          index={i}
          pairGap={pairGap}
        />
      ))}
    </div>
  );
}

function Label({ text }: { text: string }) {
  return (
    <div className="shrink-0 px-2" style={{ width: COL_W }}>
      <p className="font-mono text-[11px] uppercase tracking-[2px] text-white/30 text-center pb-3">
        {text}
      </p>
    </div>
  );
}

export function BracketTwoSided({
  left,
  right,
  final,
}: {
  left: BracketRound[];
  right: BracketRound[];
  final: WcBracketNode | null;
}) {
  if (left.length === 0) return null;
  const height = (left[0].matches.length || 1) * ROW;
  const rightCols = [...right].reverse(); // render SF→R32 left-to-right

  return (
    <div className="min-w-max px-6">
      {/* Round labels, aligned to columns */}
      <div className="flex">
        {left.map((r) => (
          <Label key={`l-${r.stage}`} text={r.stage} />
        ))}
        <Label text="Final" />
        {rightCols.map((r) => (
          <Label key={`r-${r.stage}`} text={r.stage} />
        ))}
      </div>

      {/* Tree */}
      <div className="flex" style={{ height }}>
        {left.map((round, i) => (
          <Column
            key={`l-${round.stage}`}
            round={round}
            innerSide="right"
            isOuter={i === 0}
            height={height}
          />
        ))}

        {/* Final, centred */}
        <div
          className="shrink-0 flex flex-col justify-center"
          style={{ width: COL_W, height }}
        >
          <div
            className="relative flex items-center"
            style={{ paddingLeft: STUB, paddingRight: STUB }}
          >
            <div className="flex-1 min-w-0">
              {final && <BracketMatchCard node={final} emphasis />}
            </div>
            <span
              className="absolute top-1/2 left-0"
              style={{ width: STUB, borderTop: `1px solid ${LINE}` }}
            />
            <span
              className="absolute top-1/2 right-0"
              style={{ width: STUB, borderTop: `1px solid ${LINE}` }}
            />
          </div>
        </div>

        {rightCols.map((round, i) => (
          <Column
            key={`r-${round.stage}`}
            round={round}
            innerSide="left"
            isOuter={i === rightCols.length - 1}
            height={height}
          />
        ))}
      </div>
    </div>
  );
}
