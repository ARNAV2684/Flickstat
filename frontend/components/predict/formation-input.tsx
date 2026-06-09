"use client";

import type { FormationPayload } from "@/types/prediction";

interface TeamInfo {
  name: string;
  color: string;
}

const FORMATIONS = [
  "4-3-3",
  "4-2-3-1",
  "4-4-2",
  "4-1-4-1",
  "4-5-1",
  "4-3-2-1",
  "3-5-2",
  "3-4-3",
  "3-4-2-1",
  "5-3-2",
  "5-4-1",
];

export function FormationInput({
  value,
  onChange,
  home,
  away,
}: {
  value: FormationPayload;
  onChange: (v: FormationPayload) => void;
  home: TeamInfo;
  away: TeamInfo;
}) {
  return (
    <div className="grid grid-cols-2 gap-4">
      {(["home", "away"] as const).map((side) => {
        const t = side === "home" ? home : away;
        return (
          <div key={side}>
            <p className="mb-2 text-center text-[12px] font-semibold" style={{ color: t.color }}>
              {t.name}
            </p>
            <select
              value={value[side]}
              onChange={(e) => onChange({ ...value, [side]: e.target.value })}
              className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-[14px] text-white focus:border-white/20 focus:outline-none"
              aria-label={`${t.name} formation`}
            >
              {FORMATIONS.map((f) => (
                <option key={f} value={f} className="bg-[#1A1819]">
                  {f}
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </div>
  );
}
