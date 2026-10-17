import type { WcPlayerHonour } from "@/types/wc";

/**
 * Legend trophy cabinet — basic UI (to be polished later). Renders a player's
 * `wc_player_honours` grouped by category (international / club / individual),
 * each honour shown as a card with its transparent trophy PNG, display name,
 * win count and seasons. Legend-only data, so the page should simply not
 * render this when `honours` is empty.
 *
 * Per the handoff: never show a single "total trophies" headline (counts are
 * per-trophy and TM-verified); always show per-trophy + counts.
 */

const CATEGORY_ORDER: WcPlayerHonour["category"][] = [
  "international",
  "club",
  "individual",
];

const CATEGORY_LABEL: Record<WcPlayerHonour["category"], string> = {
  international: "International",
  club: "Club",
  individual: "Individual",
};

export function WcTrophyCabinet({
  honours,
  teamColour,
}: {
  honours: WcPlayerHonour[];
  teamColour?: string | null;
}) {
  if (honours.length === 0) return null;

  const colour = teamColour || "#FF4F38";

  // Bucket by category, preserving the incoming (times_won desc) order.
  const byCategory = new Map<WcPlayerHonour["category"], WcPlayerHonour[]>();
  for (const h of honours) {
    const arr = byCategory.get(h.category) ?? [];
    arr.push(h);
    byCategory.set(h.category, arr);
  }

  return (
    <div>
      <h2 className="font-mono text-[18px] uppercase tracking-[2.5px] text-orange-500 mb-3">
        Trophy Cabinet
      </h2>

      <div className="space-y-5">
        {CATEGORY_ORDER.filter((c) => byCategory.has(c)).map((category) => {
          const items = byCategory.get(category)!;
          return (
            <div key={category}>
              <p className="font-mono text-[16px] uppercase tracking-wider text-text-primary/40 font-semibold mb-2">
                {CATEGORY_LABEL[category]}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {items.map((h) => (
                  <div
                    key={`${h.honour}-${h.seasons ?? ""}`}
                    className="relative flex items-center gap-3 rounded-2xl px-3 py-3 bg-text-primary/[0.018] border border-text-primary/[0.06]"
                  >
                    {/* Trophy image */}
                    <div className="shrink-0 w-9 h-9 flex items-center justify-center">
                      {h.trophy_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={h.trophy_url}
                          alt={h.honour}
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <span className="text-lg">🏆</span>
                      )}
                    </div>

                    {/* Name + count + seasons */}
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-text-primary/90 leading-tight truncate">
                        {h.honour}
                      </p>
                      {h.seasons && (
                        <p className="text-[11px] text-text-primary/40 mt-0.5 truncate">
                          {h.seasons}
                        </p>
                      )}
                    </div>

                    {/* Win count badge (only when > 1) */}
                    {h.times_won > 1 && (
                      <span
                        className="shrink-0 text-[12px] font-bold tabular-nums px-1.5 py-0.5 rounded-md"
                        style={{ color: colour, background: `${colour}1a` }}
                      >
                        ×{h.times_won}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
