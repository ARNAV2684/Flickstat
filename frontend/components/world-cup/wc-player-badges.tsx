import { getWcPlayerGrades } from "@/lib/queries/wc/grades";
import { badgeAspects, tierFor, scoreColour, ASPECT_NOUN } from "@/lib/utils/wc-grades";
import type { WcPlayerProfile } from "@/types/wc";

/**
 * Flickstat Grade badges — compact "Elite Finisher" style chips surfacing a
 * player's standout aspect(s) at the top of their page. Computed from the same
 * grade engine. Data-gated (nothing until the player clears the minutes floor /
 * has a standout aspect ≥ 80).
 */
export async function WcPlayerBadges({ player }: { player: WcPlayerProfile }) {
  const grades = await getWcPlayerGrades(player.lens_wc_player_id);
  if (!grades) return null;

  const badges = badgeAspects(grades);
  if (badges.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {badges.map((b) => {
        const colour = scoreColour(b.score);
        return (
          <div
            key={b.key}
            className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5"
            style={{ borderColor: `${colour}3a`, background: `${colour}14` }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill={colour} aria-hidden>
              <path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77 5.82 21l1.18-6.86-5-4.87 7.1-1.01L12 2z" />
            </svg>
            <span className="text-[12.5px] font-bold uppercase tracking-wide" style={{ color: colour }}>
              {tierFor(b.score)} {ASPECT_NOUN[b.key]}
            </span>
            <span className="font-mono text-[12.5px] font-bold tabular-nums" style={{ color: colour }}>
              {b.score}
            </span>
          </div>
        );
      })}
    </div>
  );
}
