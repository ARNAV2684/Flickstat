"use client";

import type { LineupPlayer, PassLinksPayload } from "@/types/prediction";

interface TeamInfo {
  name: string;
  color: string;
  players: LineupPlayer[];
}

const MAX_PAIRS = 3;

export function PassLinksInput({
  value,
  onChange,
  home,
  away,
}: {
  value: PassLinksPayload;
  onChange: (v: PassLinksPayload) => void;
  home: TeamInfo;
  away: TeamInfo;
}) {
  const haveLineups = home.players.length > 0 && away.players.length > 0;

  if (!haveLineups) {
    return (
      <p className="rounded-lg border border-dashed border-white/[0.08] bg-white/[0.01] p-3 text-[12px] text-white/45">
        The starting XIs aren&apos;t announced yet. This opens once lineups drop
        (about an hour before kickoff).
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <TeamPairs
        team={home}
        pairs={value.home}
        onChange={(pairs) => onChange({ ...value, home: pairs })}
      />
      <TeamPairs
        team={away}
        pairs={value.away}
        onChange={(pairs) => onChange({ ...value, away: pairs })}
      />
    </div>
  );
}

function TeamPairs({
  team,
  pairs,
  onChange,
}: {
  team: TeamInfo;
  pairs: [string, string][];
  onChange: (pairs: [string, string][]) => void;
}) {
  // Pad to MAX_PAIRS editable rows.
  const rows: [string, string][] = Array.from(
    { length: MAX_PAIRS },
    (_, i) => pairs[i] ?? ["", ""],
  );

  function setRow(i: number, slot: 0 | 1, name: string) {
    const nextRows = rows.map((r, idx) =>
      idx === i
        ? ((slot === 0 ? [name, r[1]] : [r[0], name]) as [string, string])
        : r,
    );
    // Emit only complete, distinct pairs.
    const complete = nextRows.filter((r) => r[0] && r[1] && r[0] !== r[1]);
    onChange(complete);
  }

  return (
    <div>
      <p className="mb-2 text-center text-[12px] font-semibold" style={{ color: team.color }}>
        {team.name}
      </p>
      <div className="flex flex-col gap-2">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <PlayerSelect
              players={team.players}
              value={row[0]}
              onChange={(v) => setRow(i, 0, v)}
            />
            <span className="text-[11px] text-white/30">↔</span>
            <PlayerSelect
              players={team.players}
              value={row[1]}
              onChange={(v) => setRow(i, 1, v)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function PlayerSelect({
  players,
  value,
  onChange,
}: {
  players: LineupPlayer[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-w-0 flex-1 rounded-md border border-white/[0.08] bg-white/[0.02] px-2 py-1.5 text-[12px] text-white focus:border-white/20 focus:outline-none"
    >
      <option value="" className="bg-[#1A1819]">
        —
      </option>
      {players.map((p) => (
        <option key={p.id} value={p.name} className="bg-[#1A1819]">
          {p.name}
        </option>
      ))}
    </select>
  );
}
