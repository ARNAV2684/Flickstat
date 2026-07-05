import Link from "next/link";
import type { MatchKeyEvent } from "@/types/match";

interface Props {
  events: MatchKeyEvent[];
  homeTeam: string;
  awayTeam: string;
  homeColour: string;
  awayColour: string;
  /** Base path for player profile links, e.g. "/player/" (EPL) or
   *  "/worldcup/player/" (WC). Trailing slash included. */
  playerHrefBase?: string;
}

function PlayerLink({
  name,
  slug,
  base,
}: {
  name: string;
  slug: string | null;
  base: string;
}) {
  if (!slug) return <span className="text-text-primary/75 font-semibold text-[12px]">{name}</span>;
  return (
    <Link
      href={`${base}${slug}`}
      className="text-text-primary/75 font-semibold text-[12px] hover:text-text-primary/95 transition-colors"
    >
      {name}
    </Link>
  );
}

function EventIcon({ event }: { event: MatchKeyEvent }) {
  if (event.event_type === "Goal") {
    return (
      <div className="w-[22px] h-[22px] rounded-full bg-text-primary/[0.08] flex items-center justify-center text-[11px] shrink-0">
        ⚽
      </div>
    );
  }
  if (event.event_type === "Card") {
    const isRed = event.card_type === "Red";
    return (
      <div
        className="w-[14px] h-[18px] rounded-[2px] shrink-0"
        style={{
          background: isRed ? "#E53935" : "#FDD835",
          boxShadow: isRed ? "0 0 6px #E5393550" : "0 0 6px #FDD83540",
        }}
      />
    );
  }
  // Substitution — no icon; arrows shown inline via EventContent
  return null;
}

function EventContent({
  event,
  side,
  base,
}: {
  event: MatchKeyEvent;
  side: "home" | "away";
  base: string;
}) {
  if (event.event_type === "Goal") {
    return (
      <div className="flex items-center gap-1">
        <PlayerLink name={event.player_name} slug={event.player_slug} base={base} />
        {event.is_own_goal && (
          <span className="text-[10px] font-mono font-bold text-red-400/85">(OG)</span>
        )}
      </div>
    );
  }
  if (event.event_type === "Card") {
    return <PlayerLink name={event.player_name} slug={event.player_slug} base={base} />;
  }
  // Substitution: ON player (green) and OFF player (red), one per line.
  // Arrow sits in a fixed-width box so the player-name column lines up
  // perfectly between the two stacked rows regardless of glyph metrics.
  // Mirror across the centre: home shows [name  ▲], away shows [▲  name].
  const onArrow = (
    <span className="inline-block w-3 text-center text-[#4ADE80]/85 text-[10px] font-mono font-bold leading-none">
      ▲
    </span>
  );
  const offArrow = (
    <span className="inline-block w-3 text-center text-[#F87171]/85 text-[10px] font-mono font-bold leading-none">
      ▼
    </span>
  );
  const onPlayer = (
    <PlayerLink name={event.player_name} slug={event.player_slug} base={base} />
  );
  const offPlayer = event.secondary_name ? (
    <PlayerLink name={event.secondary_name} slug={event.secondary_slug} base={base} />
  ) : null;

  return (
    <div className={`flex flex-col gap-0.5 ${side === "home" ? "items-end" : "items-start"}`}>
      <div className="flex items-center gap-1">
        {side === "home" ? (
          <>
            {onPlayer}
            {onArrow}
          </>
        ) : (
          <>
            {onArrow}
            {onPlayer}
          </>
        )}
      </div>
      {offPlayer && (
        <div className="flex items-center gap-1">
          {side === "home" ? (
            <>
              {offPlayer}
              {offArrow}
            </>
          ) : (
            <>
              {offArrow}
              {offPlayer}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function KeyEventsTimeline({
  events,
  homeTeam,
  awayTeam,
  homeColour,
  awayColour,
  playerHrefBase = "/player/",
}: Props) {
  // Filter out events for unknown players (e.g. manager cards)
  const filtered = events.filter((e) => e.player_name && e.player_name !== "Unknown");

  if (filtered.length === 0) return null;

  // Split regulation from extra time (WC knockouts). Penalty-shootout kicks are
  // already excluded upstream; EPL events have no phase → all 'regular' (no
  // divider). Partition (not minute-sort) so 2nd-half stoppage never lands in ET.
  const regular = filtered.filter((e) => e.phase !== "extra_time");
  const extra = filtered.filter((e) => e.phase === "extra_time");

  const renderRow = (event: MatchKeyEvent, key: number) => {
    const isHome = event.side === "home";
    const teamColour = isHome ? homeColour : awayColour;
    const minuteLabel =
      event.phase === "extra_time"
        ? `${event.minute}'` // real ET minute (91–120), not "90+X"
        : event.minute >= 90
          ? `90+${event.minute - 90}'`
          : `${event.minute}'`;

    return (
      <div key={key} className="flex items-start gap-0 min-h-[32px]">
        {/* Home side (left of timeline) — anchored to the centre line */}
        <div className="flex-1 min-w-0 flex items-start justify-end gap-2 pr-2 sm:pr-3">
          {isHome && (
            <>
              <EventContent event={event} side="home" base={playerHrefBase} />
              <EventIcon event={event} />
            </>
          )}
        </div>

        {/* Center minute marker */}
        <div className="w-[40px] sm:w-[44px] shrink-0 flex flex-col items-center relative">
          <div
            className="w-[7px] h-[7px] rounded-full border-2 relative z-10"
            style={{
              borderColor: `${teamColour}80`,
              background: event.event_type === "Goal" ? `${teamColour}CC` : "#0a0a0f",
            }}
          />
          <span className="font-mono text-[9px] font-semibold text-text-primary/45 mt-0.5">
            {minuteLabel}
          </span>
        </div>

        {/* Away side (right of timeline) — anchored to the centre line */}
        <div className="flex-1 min-w-0 flex items-start gap-2 pl-2 sm:pl-3">
          {!isHome && (
            <>
              <EventIcon event={event} />
              <EventContent event={event} side="away" base={playerHrefBase} />
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-4 relative overflow-hidden">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35 mb-4 relative">
        Key Events
      </p>

      <div className="relative">
        {/* Center line */}
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-text-primary/[0.04] -translate-x-1/2" />

        <div className="flex flex-col gap-1">{regular.map(renderRow)}</div>

        {extra.length > 0 && (
          <>
            {/* Full Time → Extra Time boundary */}
            <div className="relative my-3 flex items-center gap-3">
              <div className="h-px flex-1 bg-text-primary/[0.07]" />
              <span className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/40">
                Full Time
              </span>
              <div className="h-px flex-1 bg-text-primary/[0.07]" />
            </div>
            <p className="relative mb-2 text-center font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/30">
              Extra Time
            </p>
            <div className="flex flex-col gap-1">
              {extra.map((e, i) => renderRow(e, regular.length + i))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
