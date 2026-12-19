import Link from "next/link";
import Image from "next/image";
import type { TeamSearchResult } from "@/lib/queries/search";

export function TeamSearchCard({ team }: { team: TeamSearchResult }) {
  const slug = team.normalized_name.replace(/ /g, "-");

  return (
    <Link href={`/team/${slug}`}>
      <div className="flex items-center gap-3 px-4 py-3 hover:bg-bg-elevated dark:hover:bg-greys-700 transition-colors rounded-[var(--radius-badge)]">
        {team.badge_url ? (
          <Image
            src={team.badge_url}
            alt={team.name}
            width={40}
            height={40}
            className="w-10 h-10 object-contain shrink-0"
          />
        ) : (
          <div
            className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-text-primary text-label-medium"
            style={{ background: team.colour_primary ?? "#333" }}
          >
            {team.name.charAt(0)}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <p className="text-text-primary text-label-medium truncate">
            {team.name}
          </p>
          {team.league && (
            <p className="text-text-muted text-body-small truncate">{team.league}</p>
          )}
        </div>
      </div>
    </Link>
  );
}
