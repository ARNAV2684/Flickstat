import type { RefObject } from "react";
import { GroupsBlock } from "./groups-block";
import { KnockoutColumn } from "./knockout-column";
import { MatchNode } from "./match-node";
import { ConnectorLayer } from "./connector-layer";
import {
  ROUND_SEQ,
  ROUND_TABS,
  knockoutHeight,
  type ZoomConfig,
} from "@/lib/wc/bracket/layout";
import type { TournamentData } from "@/lib/wc/bracket/types";

/**
 * The horizontally-scrollable bracket surface. Lays out the groups block and
 * the five knockout columns left→right; node Y positions and the connector
 * SVG both derive from the same `layout.ts` math (no measuring). The client
 * orchestrator owns scroll/pointer state and passes the ref + handlers in.
 */
export interface CanvasHandlers {
  onScroll?: () => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  onPointerMove?: (e: React.PointerEvent) => void;
  onPointerUp?: (e: React.PointerEvent) => void;
  onPointerLeave?: (e: React.PointerEvent) => void;
  onClickCapture?: (e: React.MouseEvent) => void;
}

const roundFull = (key: string) =>
  ROUND_TABS.find((t) => t.key === key)?.full ?? key;

export function BracketCanvas({
  data,
  cfg,
  scrollRef,
  handlers,
}: {
  data: TournamentData;
  cfg: ZoomConfig;
  scrollRef: RefObject<HTMLDivElement | null>;
  handlers?: CanvasHandlers;
}) {
  const H = knockoutHeight(cfg);
  const step = cfg.nodeWidth + cfg.colGap;
  const colLeft = (ri: number) => ri * step;
  const knockoutW = (ROUND_SEQ.length - 1) * step + cfg.nodeWidth + cfg.colGap;
  const totalW = cfg.groupsWidth + cfg.colGap + knockoutW;
  const finalIndex = ROUND_SEQ.length - 1;

  const thirdPlace = data.knockout.find((m) => m.round === "3P");

  return (
    <div
      ref={scrollRef}
      onScroll={handlers?.onScroll}
      onPointerDown={handlers?.onPointerDown}
      onPointerMove={handlers?.onPointerMove}
      onPointerUp={handlers?.onPointerUp}
      onPointerLeave={handlers?.onPointerLeave}
      onClickCapture={handlers?.onClickCapture}
      tabIndex={0}
      role="region"
      aria-label="Tournament bracket — arrow keys pan, +/− zoom"
      className="hide-scrollbar select-none overflow-x-auto overscroll-x-contain outline-none focus-visible:ring-1 focus-visible:ring-[#F5C518]/40"
    >
      <div
        className="relative flex items-start motion-safe:transition-all motion-safe:duration-200 motion-safe:ease-out"
        style={{ width: totalW, paddingTop: 34, paddingBottom: 96 }}
      >
        <GroupsBlock groups={data.groups} cfg={cfg} />

        <div
          className="relative shrink-0"
          style={{ width: knockoutW, height: H, marginLeft: cfg.colGap }}
        >
          <ConnectorLayer
            matches={data.knockout}
            cfg={cfg}
            width={knockoutW}
            height={H}
          />

          {ROUND_SEQ.map((r, ri) => {
            const matches = data.knockout.filter((m) => m.round === r.key);
            return (
              <div
                key={r.key}
                className="absolute motion-safe:transition-all motion-safe:duration-200 motion-safe:ease-out"
                style={{ left: colLeft(ri), top: 0, width: cfg.nodeWidth, height: H }}
              >
                <KnockoutColumn
                  matches={matches}
                  cfg={cfg}
                  label={roundFull(r.key)}
                  finalRound={r.key === "F"}
                />
              </div>
            );
          })}

          {thirdPlace && (
            <div
              className="absolute"
              style={{
                left: colLeft(finalIndex),
                top: H / 2 + cfg.nodeHeight / 2 + 34,
                width: cfg.nodeWidth,
              }}
            >
              <span className="pointer-events-none absolute -top-[16px] left-0 font-mono text-[10px] uppercase tracking-[1.5px] text-text-primary/25">
                3rd place
              </span>
              <MatchNode match={thirdPlace} cfg={cfg} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
