import type { UclIncident } from "@/types/ucl";

/**
 * UCL key-events timeline. Shows goals (with assister), cards,
 * substitutions, VAR decisions, and period markers. Renders as a
 * single vertical column with home incidents on the left and away
 * on the right, matching the PL match page's timeline aesthetic.
 *
 * Period markers (HT, FT) render as full-width separators.
 */

interface Props {
  incidents: UclIncident[];
}

const RELEVANT_TYPES = new Set([
  "goal", "card", "substitution", "varDecision", "period",
]);

function formatMinute(inc: UclIncident): string {
  if (inc.minute == null) return "";
  if (inc.added_time && inc.added_time > 0) return `${inc.minute}+${inc.added_time}'`;
  return `${inc.minute}'`;
}

function GoalRow({ inc }: { inc: UclIncident }) {
  const isPenalty = inc.goal_type === "penalty";
  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-1.5 text-sm font-semibold">
        <span aria-hidden>⚽</span>
        <span>{inc.player_name ?? "Goal"}</span>
        {isPenalty && <span className="text-[10px] uppercase tracking-wider text-amber-600">pen</span>}
      </div>
      {inc.assist_player_name && (
        <div className="text-xs text-neutral-500">assist · {inc.assist_player_name}</div>
      )}
    </div>
  );
}

function CardRow({ inc }: { inc: UclIncident }) {
  const isRed = inc.card_type === "red" || inc.card_type === "yellowRed";
  return (
    <div className="flex items-center gap-1.5 text-sm">
      <span
        className={`inline-block h-3.5 w-2.5 rounded-sm ${
          isRed ? "bg-red-600" : "bg-amber-400"
        }`}
        aria-hidden
      />
      <span className="text-neutral-700">{inc.player_name ?? "Card"}</span>
    </div>
  );
}

function SubRow({ inc }: { inc: UclIncident }) {
  return (
    <div className="space-y-0.5 text-sm">
      <div className="flex items-center gap-1 text-emerald-700">
        <span aria-hidden>↑</span>
        <span>{inc.player_in_name ?? "—"}</span>
      </div>
      <div className="flex items-center gap-1 text-neutral-500">
        <span aria-hidden>↓</span>
        <span>{inc.player_out_name ?? "—"}</span>
      </div>
    </div>
  );
}

function VarRow({ inc }: { inc: UclIncident }) {
  const decision = inc.decision ?? "VAR";
  const human = decision
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
  return (
    <div className="text-xs">
      <div className="inline-flex items-center gap-1 rounded bg-neutral-100 px-1.5 py-0.5 font-mono uppercase tracking-wider text-neutral-600">
        VAR
      </div>
      <div className="mt-1 text-neutral-700">
        {human}
        {inc.confirmed === false && (
          <span className="ml-1 text-neutral-400">(overturned)</span>
        )}
      </div>
    </div>
  );
}

function IncidentBody({ inc }: { inc: UclIncident }) {
  switch (inc.type) {
    case "goal":         return <GoalRow inc={inc} />;
    case "card":         return <CardRow inc={inc} />;
    case "substitution": return <SubRow  inc={inc} />;
    case "varDecision":  return <VarRow  inc={inc} />;
    default:             return null;
  }
}

export function UclKeyEvents({ incidents }: Props) {
  const filtered = incidents.filter((i) => RELEVANT_TYPES.has(i.type));
  if (filtered.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">
        No key events yet.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-neutral-200 bg-white">
      <div className="border-b border-neutral-200 px-4 py-2.5">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-700">
          Key events
        </h3>
      </div>
      <ol className="divide-y divide-neutral-100">
        {filtered.map((inc) => {
          // Period rows render full-width; everything else as a 3-col strip.
          if (inc.type === "period") {
            return (
              <li
                key={inc.bsd_incident_id}
                className="flex items-center justify-center px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400"
              >
                <span className="rounded bg-neutral-100 px-2 py-0.5">{inc.text ?? ""}</span>
              </li>
            );
          }

          return (
            <li key={inc.bsd_incident_id} className="grid grid-cols-[1fr_auto_1fr] items-start gap-4 px-4 py-3">
              <div className={inc.is_home ? "text-right" : "opacity-0 pointer-events-none"} aria-hidden={!inc.is_home}>
                {inc.is_home && <IncidentBody inc={inc} />}
              </div>
              <div className="px-2 text-xs font-mono tabular-nums text-neutral-500">
                {formatMinute(inc)}
              </div>
              <div className={!inc.is_home ? "text-left" : "opacity-0 pointer-events-none"} aria-hidden={inc.is_home === true}>
                {inc.is_home === false && <IncidentBody inc={inc} />}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
