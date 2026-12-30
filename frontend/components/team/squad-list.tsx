"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import type { TeamSquadPlayer } from "@/types/team";

interface Props {
  players: TeamSquadPlayer[];
  teamColour: string | null;
  /** Open with this sort (the viz API's embeds, lib/viz). The site never passes it. */
  initialSort?: SortKey;
}

/* ═══════════════════════════════════════════════════════════
   SORT CONFIG
   ═══════════════════════════════════════════════════════════ */
type SortKey = "apps" | "minutes" | "goals" | "assists";

const SORT_OPTIONS: { key: SortKey; label: string; headerLabel: string }[] = [
  { key: "apps", label: "Apps", headerLabel: "By Appearances" },
  { key: "minutes", label: "Minutes", headerLabel: "By Minutes" },
  { key: "goals", label: "Goals", headerLabel: "By Goals" },
  { key: "assists", label: "Assists", headerLabel: "By Assists" },
];

/**
 * Which 3 stat columns to render for a given sort.
 * The active sort column is always the rightmost — it's the column the list
 * is ordered by, so keeping it adjacent to the right edge makes the sort
 * visually unambiguous. Other columns are the two next-most-relevant stats.
 */
const COLUMN_MAP: Record<SortKey, SortKey[]> = {
  apps: ["goals", "assists", "apps"],
  minutes: ["apps", "goals", "minutes"],
  goals: ["apps", "assists", "goals"],
  assists: ["apps", "goals", "assists"],
};

const COLUMN_LABEL: Record<SortKey, string> = {
  apps: "Apps",
  minutes: "Mins",
  goals: "Goals",
  assists: "Assists",
};

/* ═══════════════════════════════════════════════════════════
   VALUE ACCESSORS — format per column type
   ═══════════════════════════════════════════════════════════ */
function getValue(p: TeamSquadPlayer, key: SortKey): number {
  switch (key) {
    case "apps":
      return p.apps;
    case "minutes":
      return p.minutes;
    case "goals":
      return p.goals;
    case "assists":
      return p.assists;
  }
}

function formatValue(p: TeamSquadPlayer, key: SortKey): string {
  switch (key) {
    case "apps":
      return String(p.apps);
    case "minutes":
      return p.minutes.toLocaleString("en-GB");
    case "goals":
      return String(p.goals);
    case "assists":
      return String(p.assists);
  }
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */
export function SquadList({ players, teamColour, initialSort }: Props) {
  const colour = teamColour ?? "#888888";
  const [sortKey, setSortKey] = useState<SortKey>(initialSort ?? "apps");

  const sorted = useMemo(() => {
    return [...players].sort((a, b) => getValue(b, sortKey) - getValue(a, sortKey));
  }, [players, sortKey]);

  const columns = COLUMN_MAP[sortKey];
  const headerLabel =
    SORT_OPTIONS.find((o) => o.key === sortKey)?.headerLabel ?? "By Appearances";

  return (
    <div>
      {/* Section label — updates with active sort */}
      <p className="text-eyebrow text-text-primary/45 mb-3">
        Squad &middot; {headerLabel}
      </p>

      {/* Sort pills — mirrors pass-map filter style */}
      <div className="flex gap-2 overflow-x-auto pb-3 -mx-0.5 px-0.5">
        {SORT_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            onClick={() => setSortKey(opt.key)}
            className={`shrink-0 px-3 py-1 rounded-full text-label-small border transition-all ${
              sortKey === opt.key
                ? "bg-text-primary/[0.07] border-text-primary/20 text-text-primary/70"
                : "bg-transparent border-text-primary/[0.08] text-text-primary/25"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col">
        {sorted.map((p) => {
          const href = p.normalized_name
            ? `/player/${p.normalized_name.replace(/ /g, "-")}`
            : "#";

          return (
            <div
              key={p.lens_player_id}
              className="flex items-center gap-[10px] py-[10px] border-b border-text-primary/[0.03]"
            >
              {/* Photo */}
              <div
                className="w-8 h-8 rounded-full overflow-hidden shrink-0 flex items-center justify-center"
                style={{ backgroundColor: `${colour}22` }}
              >
                {p.cutout_url || p.photo_url ? (
                  <Image
                    src={p.cutout_url ?? p.photo_url!}
                    alt={p.name}
                    width={32}
                    height={32}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span
                    className="text-label-small"
                    style={{ color: colour }}
                  >
                    {p.name.charAt(0)}
                  </span>
                )}
              </div>

              {/* Info */}
              <div className="flex flex-col min-w-0 flex-1">
                <Link
                  href={href}
                  className="text-label-small text-text-primary/65 truncate hover:text-text-primary/90 transition-colors"
                >
                  {p.name}
                </Link>
                <span className="text-eyebrow text-text-primary/18">
                  {p.position ?? "Unknown"}
                </span>
              </div>

              {/* Stats — dynamic columns, active sort stat is rightmost & tinted */}
              <div className="flex items-center gap-3 shrink-0">
                {columns.map((colKey) => {
                  const isActive = colKey === sortKey;
                  return (
                    <div
                      key={colKey}
                      className={`text-center ${
                        colKey === "minutes" ? "min-w-[40px]" : "min-w-[32px]"
                      }`}
                    >
                      <p
                        className="text-stat-xs"
                        style={
                          isActive
                            ? {
                                color: colour,
                                textShadow: `0 0 8px ${colour}50`,
                              }
                            : { color: "rgba(var(--fs-ink-rgb),0.4)" }
                        }
                      >
                        {formatValue(p, colKey)}
                      </p>
                      <p
                        className={`text-eyebrow mt-0.5 ${
                          isActive ? "text-text-primary/35" : "text-text-primary/12"
                        }`}
                      >
                        {COLUMN_LABEL[colKey]}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
