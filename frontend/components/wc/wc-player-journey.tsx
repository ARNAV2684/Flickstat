import type { WcPlayerJourney } from "@/types/wc";

/**
 * Legend WC journey — a strip of the player's past World Cups
 * (`wc_player_history`): year, how their team finished, and any curated note
 * (Golden Ball/Boot, etc.). appearances/goals shown when sourced. Legend-only,
 * so renders nothing when empty.
 */
export function WcJourney({ journey }: { journey: WcPlayerJourney[] }) {
  if (journey.length === 0) return null;

  return (
    <section>
      <h2 className="font-mono text-[18px] uppercase tracking-[2.5px] text-orange-500 mb-3">
        World Cup journey
      </h2>

      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] divide-y divide-text-primary/[0.04]">
        {journey.map((j) => {
          const tally = [
            j.appearances != null ? `${j.appearances} apps` : null,
            j.goals != null && j.goals > 0 ? `${j.goals} goals` : null,
            j.assists != null && j.assists > 0 ? `${j.assists} assists` : null,
          ]
            .filter(Boolean)
            .join(" · ");

          return (
            <div
              key={j.tournament_year}
              className="flex items-center gap-4 px-4 py-3.5"
            >
              <span className="font-mono text-[15px] font-black text-text-primary shrink-0 w-12">
                {j.tournament_year}
              </span>
              <div className="flex-1 min-w-0">
                {j.finish_with_team && (
                  <p className="text-[14px] font-semibold text-text-primary/90 truncate">
                    {j.finish_with_team}
                  </p>
                )}
                <p className="text-[12px] text-text-primary/45 truncate">
                  {[tally, j.notable_note].filter(Boolean).join(" · ") || "—"}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
