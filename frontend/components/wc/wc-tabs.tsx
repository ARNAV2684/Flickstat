"use client";

import { useState } from "react";

/**
 * Generic pill-tab switcher for the WC area (nation page modes, etc.), modelled
 * on the EPL team tabs. Panels stay mounted (hidden, not unmounted) so any
 * client state is preserved across tab switches. Active pill themed with the
 * nation accent.
 */
export function WcTabs({
  tabs,
  accent,
}: {
  tabs: { label: string; content: React.ReactNode }[];
  accent: string;
}) {
  const [active, setActive] = useState(0);

  return (
    <div>
      <div className="flex gap-2 overflow-x-auto pb-1 hide-scrollbar -mx-4 px-4 md:-mx-8 md:px-8">
        {tabs.map((t, idx) => {
          const isActive = active === idx;
          return (
            <button
              key={t.label}
              type="button"
              onClick={() => setActive(idx)}
              aria-pressed={isActive}
              className={`shrink-0 rounded-full px-4 py-1.5 text-[12px] font-bold whitespace-nowrap border transition-all ${
                isActive
                  ? "text-text-primary"
                  : "bg-transparent border-text-primary/[0.06] text-text-primary/35 hover:text-text-primary/60 hover:border-text-primary/15"
              }`}
              style={
                isActive
                  ? {
                      borderColor: accent,
                      background: `${accent}1a`,
                      boxShadow: `0 0 18px ${accent}22`,
                    }
                  : undefined
              }
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        {tabs.map((t, idx) => (
          <div key={t.label} className={active === idx ? "" : "hidden"}>
            {t.content}
          </div>
        ))}
      </div>
    </div>
  );
}
