"use client";

import { useState } from "react";

interface Props {
  teamColour: string | null;
  formationSquadTab: React.ReactNode;
  fixturesTab: React.ReactNode;
  standingsTab: React.ReactNode;
  analyticsTab: React.ReactNode;
  mediaTab: React.ReactNode;
}

const TAB_LABELS = ["Squad", "Fixtures", "Standings", "Analytics", "Media"] as const;
type TabIndex = 0 | 1 | 2 | 3 | 4;

export function TeamTabs({
  teamColour,
  formationSquadTab,
  fixturesTab,
  standingsTab,
  analyticsTab,
  mediaTab,
}: Props) {
  const [activeTab, setActiveTab] = useState<TabIndex>(0);

  const panels = [formationSquadTab, fixturesTab, standingsTab, analyticsTab, mediaTab];

  return (
    <div>
      {/* Pill row */}
      <div className="flex gap-2 overflow-x-auto pb-1 hide-scrollbar -mx-4 px-4 md:-mx-8 md:px-8">
        {TAB_LABELS.map((label, idx) => {
          const isActive = activeTab === idx;
          return (
            <button
              key={label}
              onClick={() => setActiveTab(idx as TabIndex)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-[11px] font-bold transition-all duration-300 whitespace-nowrap flex items-center border ${
                isActive
                  ? "bg-white/10 text-white shadow-[0_0_15px_rgba(255,255,255,0.05)] border-white/15"
                  : "bg-transparent border-white/5 text-white/30 hover:text-white/50 hover:border-white/10"
              } ${label === "Analytics" && !isActive ? "animate-border-glow" : ""}`}
              style={{
                borderColor: isActive ? (teamColour ?? "rgba(255,255,255,0.15)") : undefined,
                boxShadow: isActive ? `0 0 20px ${teamColour}15` : undefined,
                // @ts-ignore
                "--glow-color": teamColour ?? "rgba(255,255,255,0.15)"
              }}
            >
              {label === "Analytics" && !isActive ? (
                <span className="animate-text-glow">{label}</span>
              ) : (
                label
              )}
            </button>
          );
        })}
      </div>

      {/* Tab panels — hidden, not unmounted, to preserve canvas state */}
      <div className="mt-4">
        {panels.map((panel, idx) => (
          <div key={idx} className={activeTab === idx ? "" : "hidden"}>
            {panel}
          </div>
        ))}
      </div>
    </div>
  );
}
