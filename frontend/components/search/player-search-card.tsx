import Image from "next/image";
import Link from "next/link";
import type { SearchResult } from "@/lib/queries/search";
import { slugify } from "@/lib/utils";

export function PlayerSearchCard({ player }: { player: SearchResult }) {
  const slug = slugify(player.normalized_name ?? player.name);

  return (
    <Link href={`/player/${slug}`}>
      <div className="flex items-center gap-3 px-4 py-3 hover:bg-bg-elevated transition-colors rounded-[var(--radius-badge)]">
        {/* Photo */}
        {player.photo_url ? (
          <Image
            src={player.photo_url}
            alt={player.name}
            width={40}
            height={40}
            className="rounded-full object-cover bg-bg-elevated shrink-0"
          />
        ) : (
          <div className="w-10 h-10 rounded-full bg-bg-elevated shrink-0 flex items-center justify-center text-text-muted text-sm">
            {player.name.charAt(0)}
          </div>
        )}

        {/* Name + team */}
        <div className="flex-1 min-w-0">
          <p className="text-text-primary text-sm font-medium truncate">
            {player.name}
          </p>
          <p className="text-text-muted text-xs truncate">
            {player.team_name ?? "—"}
            {player.position ? ` · ${player.position}` : ""}
          </p>
        </div>

        {/* Badge + rating */}
        <div className="flex items-center gap-2 shrink-0">
          {player.overall_rating_ws != null && (
            <span
              className={`text-xs font-medium tabular-nums ${
                player.overall_rating_ws >= 7.5
                  ? "text-text-primary"
                  : player.overall_rating_ws >= 7.0
                    ? "text-text-primary"
                    : "text-text-muted"
              }`}
            >
              {player.overall_rating_ws.toFixed(2)}
            </span>
          )}
          {player.badge_url && (
            <Image src={player.badge_url} alt="" width={20} height={20} />
          )}
        </div>
      </div>
    </Link>
  );
}
