"use client";

import { useState } from "react";

interface Props {
  summaryTab: React.ReactNode;
  statsTab: React.ReactNode;
}

const TAB_LABELS = ["Summary", "Stats"] as const;

export function MatchTabs({ summaryTab, statsTab }: Props) {
  const [activeTab, setActiveTab] = useState<0 | 1>(0);

  const panels = [summaryTab, statsTab];

  return (
    <div>
      {/* Pill row */}
      <div className="flex gap-2">
        {TAB_LABELS.map((label, idx) => {
          const isActive = activeTab === idx;
          return (
            <button
              key={label}
              onClick={() => setActiveTab(idx as 0 | 1)}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-text-primary/5 border border-text-primary/[0.08] text-text-primary/60"
                  : "bg-transparent border border-text-primary/5 text-text-primary/25"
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
