import Image from "next/image";
import Link from "next/link";
import type { SearchResult } from "@/lib/queries/search";
import { slugify } from "@/lib/utils";

export function PlayerSearchCard({ player }: { player: SearchResult }) {
  // Prefer the canonical slug supplied by the query (WC search provides the
  // collision-aware slug); fall back to slugifying the name.
  const slug = player.slug ?? slugify(player.normalized_name ?? player.name);
  const href =
    player.source === "epl" ? `/player/${slug}` : `/worldcup/player/${slug}`;

  // Prefer the transparent cutout (consistent with the profile page); fall
  // back to the headshot. object-top keeps the face in frame for cutouts.
  const img = player.cutout_url ?? player.photo_url;

  return (
    <Link href={href}>
      <div className="flex items-center gap-3 px-4 py-3 hover:bg-bg-elevated dark:hover:bg-greys-700 transition-colors rounded-[var(--radius-badge)]">
        {/* Photo */}
        {img ? (
          <Image
            src={img}
            alt={player.name}
            width={40}
            height={40}
            className="rounded-full object-cover object-top bg-bg-elevated dark:bg-greys-700 shrink-0"
          />
        ) : (
          <div className="w-10 h-10 rounded-full bg-bg-elevated dark:bg-greys-700 shrink-0 flex items-center justify-center text-text-muted text-label-medium">
            {player.name.charAt(0)}
          </div>
        )}

        {/* Name + team */}
        <div className="flex-1 min-w-0">
          <p className="text-text-primary text-label-medium truncate">
            {player.name}
          </p>
          <p className="text-text-muted text-body-small truncate">
            {player.team_name ?? "—"}
            {player.position ? ` · ${player.position}` : ""}
          </p>
        </div>

        {/* Team badge */}
        {player.badge_url && (
          <Image
            src={player.badge_url}
            alt=""
            width={20}
            height={20}
            className="shrink-0"
          />
        )}
      </div>
    </Link>
  );
}
