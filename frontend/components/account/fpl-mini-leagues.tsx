import { ArrowDown, ArrowUp, ChevronDown, Minus } from "lucide-react";
import {
  formatCompact,
  formatNumber,
  type JourneyLeague,
  type RankMovement,
} from "@/lib/utils/fpl-journey";
import { cn } from "@/lib/utils";

/** Rows on show before the rest fold away. */
const VISIBLE = 6;

/**
 * Where the manager stands in each league: the ones people joined first, then
 * FPL's automatic ones folded underneath.
 *
 * Folding is `<details>`, so this stays a server component.
 */
export function FplMiniLeagues({
  joined,
  automatic,
}: {
  joined: JourneyLeague[];
  automatic: JourneyLeague[];
}) {
  // Folding one or two rows away would save no space.
  const visible = joined.length <= VISIBLE + 2 ? joined : joined.slice(0, VISIBLE);
  const rest = joined.slice(visible.length);

  return (
    <div>
      {joined.length > 0 ? (
        <LeagueList leagues={visible} />
      ) : (
        <p className="py-4 text-body-medium text-text-primary/65">
          You aren&apos;t in any private leagues. Join or create one on the FPL
          site and it will show up here.
        </p>
      )}
      {rest.length > 0 && (
        <Fold label={`${rest.length} more leagues`}>
          <LeagueList leagues={rest} />
        </Fold>
      )}
      {automatic.length > 0 && (
        <Fold
          label={`FPL's automatic leagues (${automatic.length})`}
          open={joined.length === 0}
        >
          <LeagueList leagues={automatic} />
        </Fold>
      )}
    </div>
  );
}

function Fold({
  label,
  open,
  children,
}: {
  label: string;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={open} className="group border-t border-text-primary/[0.06]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-label-small text-text-primary/80 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-league-primary [&::-webkit-details-marker]:hidden">
        {label}
        <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
      </summary>
      {children}
    </details>
  );
}

function LeagueList({ leagues }: { leagues: JourneyLeague[] }) {
  return (
    <ul className="divide-y divide-text-primary/[0.06]">
      {leagues.map((league) => (
        <li
          key={league.key}
          className="grid grid-cols-[minmax(0,1fr)_auto_3.75rem] items-center gap-x-2 py-3"
        >
          <div>
            {/* Wraps rather than truncates: a phone has no hover to reveal a
                cut name. */}
            <p className="text-label-medium wrap-anywhere text-text-primary/90">
              {league.name}
            </p>
            {league.headToHead && (
              <p className="text-body-small text-text-primary/65">Head-to-head</p>
            )}
          </div>
          <Standing league={league} />
          <Movement movement={league.movement} />
        </li>
      ))}
    </ul>
  );
}

function Standing({ league }: { league: JourneyLeague }) {
  if (league.rank === null) {
    return (
      <p className="text-right text-body-small text-text-primary/65">
        {league.startsInGameweek === null
          ? "Not ranked yet"
          : `Starts Gameweek ${league.startsInGameweek}`}
      </p>
    );
  }
  return (
    <p className="flex flex-col items-end @min-[560px]:flex-row @min-[560px]:items-baseline @min-[560px]:gap-1.5">
      <span className="text-stat-small text-text-primary">
        <span className="sr-only">Rank </span>
        {formatNumber(league.rank)}
      </span>
      {league.total !== null && (
        <span className="text-body-small text-text-primary/65">
          {" "}
          of {formatCompact(league.total)}
        </span>
      )}
    </p>
  );
}

/* The colour sits behind the arrow: as the arrow itself, the green is only
   2.5:1 on the light card. */
const MOVEMENT = {
  up: { Icon: ArrowUp, colour: "bg-result-win/30", word: "Up" },
  down: { Icon: ArrowDown, colour: "bg-result-loss/30", word: "Down" },
  same: { Icon: Minus, colour: "", word: "No change" },
} as const;

function Movement({ movement }: { movement: RankMovement | null }) {
  // An empty cell, so the ranks above and below stay in line.
  if (!movement) return <span />;
  const { Icon, colour, word } = MOVEMENT[movement.direction];
  return (
    <p className="flex items-center justify-end gap-1 text-stat-xs text-text-primary/80">
      <span
        aria-hidden
        className={cn(
          "flex size-4 shrink-0 items-center justify-center rounded-full",
          colour,
        )}
      >
        <Icon className="size-3" strokeWidth={2.5} />
      </span>
      <span className="sr-only">{word} </span>
      {movement.direction !== "same" && formatCompact(movement.places)}
    </p>
  );
}
