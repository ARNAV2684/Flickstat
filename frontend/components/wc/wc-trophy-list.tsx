import type { WcTmTrophy } from "@/types/wc";

/**
 * Simple trophy list for non-legends, from Transfermarkt's headline cabinet
 * (`trophies_tm`). Deliberately lighter than the legends' ornate
 * WcTrophyCabinet — title + ×count + small badge. Badges are TM-hosted, so we
 * use a plain <img> (no next/image domain config); generic "default" badges
 * fall back to a 🏆. Renders nothing when the player has no trophies.
 */
export function WcTrophyList({
  trophies,
  accent,
}: {
  trophies: WcTmTrophy[];
  accent?: string | null;
}) {
  if (trophies.length === 0) return null;
  const colour = accent || "#FF4F38";

  return (
    <section>
      <h2 className="font-mono text-[18px] uppercase tracking-[2.5px] text-orange-500 mb-3">
        Honours
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {trophies.map((t) => {
          const hasBadge = t.badge_url && !t.badge_url.includes("default");
          return (
            <div
              key={`${t.title}-${t.count}`}
              className="flex items-center gap-3 rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.02] px-3 py-2.5"
            >
              <div className="shrink-0 w-8 h-8 flex items-center justify-center">
                {hasBadge ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={t.badge_url as string}
                    alt=""
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <span className="text-base">🏆</span>
                )}
              </div>
              <span className="flex-1 min-w-0 text-[14px] font-semibold text-text-primary/90 truncate">
                {t.title}
              </span>
              {t.count > 1 && (
                <span
                  className="shrink-0 font-mono text-[12px] font-bold tabular-nums px-1.5 py-0.5 rounded-md"
                  style={{ color: colour, background: `${colour}1a` }}
                >
                  ×{t.count}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
