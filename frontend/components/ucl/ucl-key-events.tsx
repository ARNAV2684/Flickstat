import type { UclIncident } from "@/types/ucl";

/**
 * UCL key-events timeline. Single column with a centered minute
 * spine; home incidents flow right-aligned to the left of the
 * minute, away incidents left-aligned to the right. Tight rows
 * (no awkward whitespace), explicit text colors throughout so
 * scorer names are visible on the dark glass card.
 */

interface Props { incidents: UclIncident[]; }

const RELEVANT = new Set(["goal", "card", "substitution", "varDecision", "period"]);

function fmtMin(inc: UclIncident): string {
  if (inc.minute == null) return "";
  if (inc.added_time && inc.added_time > 0) return `${inc.minute}+${inc.added_time}'`;
  return `${inc.minute}'`;
}

function GoalRow({ inc, side }: { inc: UclIncident; side: "left" | "right" }) {
  const isPenalty = inc.goal_type === "penalty";
  return (
    <div className={side === "left" ? "text-right" : "text-left"}>
      <div className="flex items-center gap-1.5 text-sm font-semibold text-text-primary"
           style={{ justifyContent: side === "left" ? "flex-end" : "flex-start" }}>
        {side === "right" && <span aria-hidden>⚽</span>}
        <span>{inc.player_name ?? "Goal"}</span>
        {isPenalty && <span className="text-[10px] uppercase tracking-wider text-amber-300">pen</span>}
        {side === "left" && <span aria-hidden>⚽</span>}
      </div>
      {inc.assist_player_name && (
        <div className="mt-0.5 text-[11px] text-text-primary/55">assist · {inc.assist_player_name}</div>
      )}
    </div>
  );
}

function CardRow({ inc, side }: { inc: UclIncident; side: "left" | "right" }) {
  const isRed = inc.card_type === "red" || inc.card_type === "yellowRed";
  return (
    <div className={`flex items-center gap-1.5 text-sm text-text-primary/85 ${side === "left" ? "justify-end" : ""}`}>
      {side === "right" && <span className={`inline-block h-3.5 w-2.5 rounded-sm ${isRed ? "bg-red-500" : "bg-amber-400"}`} aria-hidden />}
      <span>{inc.player_name ?? "Card"}</span>
      {side === "left" && <span className={`inline-block h-3.5 w-2.5 rounded-sm ${isRed ? "bg-red-500" : "bg-amber-400"}`} aria-hidden />}
    </div>
  );
}

function SubRow({ inc, side }: { inc: UclIncident; side: "left" | "right" }) {
  return (
    <div className={`text-sm ${side === "left" ? "text-right" : "text-left"}`}>
      <div className="text-emerald-300">↑ {inc.player_in_name ?? "—"}</div>
      <div className="text-text-primary/45">↓ {inc.player_out_name ?? "—"}</div>
    </div>
  );
}

function VarRow({ inc, side }: { inc: UclIncident; side: "left" | "right" }) {
  const human = (inc.decision ?? "VAR").replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).trim();
  return (
    <div className={`text-xs ${side === "left" ? "text-right" : "text-left"}`}>
      <span className="inline-flex items-center gap-1 rounded bg-text-primary/10 px-1.5 py-0.5 font-mono uppercase tracking-wider text-text-primary/70">VAR</span>
      <div className="mt-1 text-text-primary/75">
        {human}
        {inc.confirmed === false && <span className="ml-1 text-text-primary/40">(overturned)</span>}
      </div>
    </div>
  );
}

function Body({ inc, side }: { inc: UclIncident; side: "left" | "right" }) {
  switch (inc.type) {
    case "goal":         return <GoalRow inc={inc} side={side} />;
    case "card":         return <CardRow inc={inc} side={side} />;
    case "substitution": return <SubRow  inc={inc} side={side} />;
    case "varDecision":  return <VarRow  inc={inc} side={side} />;
    default:             return null;
  }
}

/** Skip BSD junk rows: incidents whose minute is negative (BSD ships
 *  these for unverified post-FT events) or whose only player text is
 *  "Unknown". Period rows pass through unconditionally. */
function isUsable(inc: UclIncident): boolean {
  if (inc.type === "period") return true;
  if (inc.minute != null && inc.minute < 0) return false;
  if (inc.type === "card" || inc.type === "goal" || inc.type === "varDecision") {
    const name = (inc.player_name ?? "").trim();
    if (!name || name.toLowerCase() === "unknown") return false;
  }
  if (inc.type === "substitution") {
    const inName  = (inc.player_in_name  ?? "").trim();
    const outName = (inc.player_out_name ?? "").trim();
    if ((!inName || inName.toLowerCase() === "unknown") &&
        (!outName || outName.toLowerCase() === "unknown")) return false;
  }
  return true;
}

export function UclKeyEvents({ incidents }: Props) {
  const filtered = incidents.filter((i) => RELEVANT.has(i.type) && isUsable(i));
  if (filtered.length === 0) {
    return (
      <div className="rounded-xl bg-text-primary/[0.04] backdrop-blur-md ring-1 ring-text-primary/10 p-6 text-center text-sm text-text-primary/50">
        No key events yet.
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-text-primary/[0.04] backdrop-blur-md ring-1 ring-text-primary/10 overflow-hidden">
      <div className="border-b border-text-primary/10 px-4 py-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-text-primary/60">Key events</h3>
      </div>
      <ol className="divide-y divide-text-primary/5">
        {filtered.map((inc) => {
          if (inc.type === "period") {
            return (
              <li key={inc.bsd_incident_id} className="flex items-center justify-center px-4 py-1.5">
                <span className="rounded bg-text-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-text-primary/50">{inc.text ?? ""}</span>
              </li>
            );
          }
          return (
            <li key={inc.bsd_incident_id} className="grid grid-cols-[1fr_56px_1fr] items-center gap-3 px-4 py-2.5">
              <div className={inc.is_home ? "" : "invisible"}>
                {inc.is_home && <Body inc={inc} side="left" />}
              </div>
              <div className="text-center text-[11px] font-mono tabular-nums text-text-primary/45">{fmtMin(inc)}</div>
              <div className={!inc.is_home ? "" : "invisible"}>
                {inc.is_home === false && <Body inc={inc} side="right" />}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
