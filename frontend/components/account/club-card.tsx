import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { VenueIcon } from "@/components/player/venue-icon";
import { ordinal } from "@/components/team/season-trajectory-model";
import { KickoffStamp } from "@/components/ui/local-time";
import type { FavouriteClub, FormResult } from "@/lib/queries/favourites";

const RESULT: Record<FormResult, { word: string; className: string }> = {
  W: { word: "won", className: "bg-result-win" },
  D: { word: "drew", className: "bg-result-draw" },
  L: { word: "lost", className: "bg-result-loss" },
};

/** The favourite club: where it stands, how it is going, who is next. */
export function ClubCard({
  club,
  leagueName,
}: {
  club: FavouriteClub;
  leagueName: string | null;
}) {
  const { standing, form, next } = club;

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018]">
      <Link
        href={`/team/${club.slug}`}
        className="flex items-center gap-3 p-4 transition-colors hover:bg-text-primary/[0.03]"
      >
        {club.badgeUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={club.badgeUrl}
            alt=""
            width={40}
            height={40}
            className="h-10 w-10 shrink-0 object-contain"
          />
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-title-xs text-text-primary">
            {club.name}
          </span>
          <span className="block truncate text-body-small text-text-primary/65">
            {standing
              ? [`${ordinal(standing.position)} place`, leagueName]
                  .filter(Boolean)
                  .join(", ")
              : "View club page"}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-text-primary/60" />
      </Link>

      {standing ? (
        <dl className="grid grid-cols-3 border-t border-text-primary/[0.06] py-3">
          <Figure label="Points" value={String(standing.points)} />
          <Figure label="Played" value={String(standing.played)} />
          <Figure
            label="Goal diff."
            value={
              standing.goalDifference > 0
                ? `+${standing.goalDifference}`
                : String(standing.goalDifference).replace("-", "−")
            }
          />
        </dl>
      ) : null}

      {form.length > 0 ? (
        <div className="flex items-center justify-between gap-3 border-t border-text-primary/[0.06] px-4 py-3">
          <span className="text-body-small text-text-primary/65">
            Last {form.length}, newest on the right
          </span>
          <ol className="flex gap-1">
            {form.map((r, i) => (
              <li
                key={i}
                className={`flex size-5 items-center justify-center rounded text-stat-xs font-bold text-greys-950 ${RESULT[r].className}`}
              >
                <span aria-hidden>{r}</span>
                <span className="sr-only">{RESULT[r].word}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {next ? (
        <div className="flex items-center gap-3 border-t border-text-primary/[0.06] px-4 py-3">
          {next.opponentBadge ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={next.opponentBadge}
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 shrink-0 object-contain"
            />
          ) : null}
          <span className="min-w-0 flex-1">
            <span className="block text-body-small text-text-primary/65">
              Next match
            </span>
            <span className="flex items-center gap-1.5">
              <span className="truncate text-label-medium text-text-primary">
                {next.opponent}
              </span>
              <VenueIcon venue={next.isHome ? "H" : "A"} on size={16} />
            </span>
          </span>
          <span className="shrink-0 text-right text-stat-xs text-text-primary/75">
            <KickoffStamp
              matchDate={next.matchDate}
              kickoffUtc={next.kickoffUtc}
              timeClassName="block"
            />
          </span>
        </div>
      ) : null}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse px-4 [&+&]:border-l [&+&]:border-text-primary/[0.06]">
      <dt className="text-body-small text-text-primary/65">{label}</dt>
      <dd className="text-stat-medium text-text-primary">{value}</dd>
    </div>
  );
}
