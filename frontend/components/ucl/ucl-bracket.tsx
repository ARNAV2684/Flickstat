import type { UclFixture } from "@/types/ucl";
import { UclMatchCard } from "./ucl-match-card";

/**
 * UCL bracket — fixtures grouped by round. Order is fixed
 * (Round of 16 → QF → SF → Final), and within each round we sort
 * by date. Two SF leg-1s + 2 SF leg-2s = 4 cards in the SF row,
 * then the Final card on its own row.
 */

interface Props {
  fixtures: UclFixture[];
  season: string;
}

const ROUND_ORDER = ["Round of 16", "Quarter-finals", "Semifinals", "Final"];

export function UclBracket({ fixtures, season }: Props) {
  // Group by round_name in canonical order; unknown rounds fall to a
  // trailing "Other" bucket so they don't disappear silently.
  const byRound = new Map<string, UclFixture[]>();
  for (const f of fixtures) {
    const r = f.round_name ?? "Other";
    const arr = byRound.get(r) ?? [];
    arr.push(f);
    byRound.set(r, arr);
  }
  for (const arr of byRound.values()) {
    arr.sort((a, b) => (a.event_date ?? "").localeCompare(b.event_date ?? ""));
  }
  const orderedRounds = [
    ...ROUND_ORDER.filter((r) => byRound.has(r)),
    ...Array.from(byRound.keys()).filter((r) => !ROUND_ORDER.includes(r)),
  ];

  if (orderedRounds.length === 0) {
    return (
      <div className="rounded-xl border border-text-primary/10 bg-text-primary/5 p-8 text-center text-sm text-text-primary/60">
        No fixtures yet.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {orderedRounds.map((round) => (
        <section key={round} className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-text-primary/60">
            {round}
          </h2>
          <div className={`grid gap-3 ${
            round === "Final"
              ? "grid-cols-1 sm:max-w-md"
              : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          }`}>
            {byRound.get(round)!.map((f) => (
              <UclMatchCard key={f.bsd_event_id} fixture={f} season={season} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
