import { getWcPlayerGrades } from "@/lib/queries/wc/grades";
import { badgeAspects, tierFor, ASPECT_NOUN } from "@/lib/utils/wc/grades";

/**
 * Flickstat Grade badges — compact "Elite Finisher" style chips surfacing a
 * player's standout aspect(s) at the top of their page. Computed from the same
 * grade engine. Data-gated (nothing until the player clears the minutes floor /
 * has a standout aspect ≥ 80).
 */
export async function WcPlayerBadges({ player }: { player: { lens_wc_player_id?: string; lens_player_id?: string } }) {
  const playerId = player.lens_wc_player_id ?? player.lens_player_id;
  if (!playerId) return null;
  const grades = await getWcPlayerGrades(playerId);
  if (!grades) return null;

  const badges = badgeAspects(grades);
  if (badges.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap gap-2 border-t border-text-primary/10 pt-3">
      {badges.map((b) => {
        return (
          <div
            key={b.key}
            className="inline-flex items-center gap-1.5 rounded-full border border-orange-100 dark:border-orange-500/20 bg-orange-50 dark:bg-orange-500/10 px-3 py-1 text-xs font-bold tracking-wide text-orange-500 shadow-[0_0_12px] shadow-orange-500/15 z-50"
          >
            <svg className="h-6 w-6 fill-current" viewBox="0 0 24 24">
              <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
            </svg>
            <span className="uppercase font-mono text-[12px]">
              {tierFor(b.score)} {ASPECT_NOUN[b.key]}
            </span>
            <span className="ml-1 rounded-full bg-orange-500 px-1.5 py-0.5 text-[12px] font-black text-bg-primary">
              {b.score}
            </span>
          </div>
        );
      })}
    </div>
  );
}
