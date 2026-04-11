"use client";

import { useState } from "react";

interface Props {
  teamColour: string | null;
  formationSquadTab: React.ReactNode;
  fixturesStandingsTab: React.ReactNode;
  analyticsTab: React.ReactNode;
}

const TAB_LABELS = ["Squad", "Fixtures", "Analytics"] as const;

export function TeamTabs({
  teamColour,
  formationSquadTab,
  fixturesStandingsTab,
  analyticsTab,
}: Props) {
  const [activeTab, setActiveTab] = useState<0 | 1 | 2>(0);

  const panels = [formationSquadTab, fixturesStandingsTab, analyticsTab];

  return (
    <div>
      {/* Pill row */}
      <div className="flex gap-2">
        {TAB_LABELS.map((label, idx) => {
          const isActive = activeTab === idx;
          return (
            <button
              key={label}
              onClick={() => setActiveTab(idx as 0 | 1 | 2)}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-white/5 border border-white/[0.08] text-white/60"
                  : "bg-transparent border border-white/5 text-white/25"
              }`}
            >
              {label}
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
