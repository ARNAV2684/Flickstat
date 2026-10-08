import Link from "next/link";
import type { MatchKeyEvent } from "@/types/match";
import { GoalIcon } from "./icons/goal-icon";

const YELLOW = "#FDD835";
const RED = "#E53935";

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
  if (!slug)
    return (
      <span className="min-w-0 truncate text-text-primary/75 font-semibold text-[12px]">{name}</span>
    );
  return (
    // py/-my pads the tap target without moving the row.
    <Link
      href={`${base}${slug}`}
      className="min-w-0 truncate py-1.5 -my-1.5 rounded-sm text-text-primary/75 font-semibold text-[12px] hover:text-text-primary/95 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-text-primary/50"
    >
      {name}
    </Link>
  );
}

function CardShape({ colour, className = "" }: { colour: string; className?: string }) {
  return (
    <div
      className={`w-[14px] h-[18px] rounded-[2px] shrink-0 ${className}`}
      style={{ background: colour, boxShadow: `0 0 6px ${colour}45` }}
    />
  );
}

/** A yellow card with the red one laid over it, offset. */
function SecondYellowIcon() {
  return (
    <div role="img" aria-label="Second yellow card" className="relative w-[19px] h-[21px] shrink-0">
      <CardShape colour={YELLOW} className="absolute left-0 top-0" />
      <CardShape colour={RED} className="absolute left-[5px] top-[3px]" />
    </div>
  );
}

function CardIcon({ cardType }: { cardType: MatchKeyEvent["card_type"] }) {
  if (cardType === "SecondYellow") return <SecondYellowIcon />;
  const isRed = cardType === "Red";
  return (
    <div role="img" aria-label={isRed ? "Red card" : "Yellow card"} className="shrink-0">
      <CardShape colour={isRed ? RED : YELLOW} />
    </div>
  );
}

function EventIcon({ event }: { event: MatchKeyEvent }) {
  if (event.event_type === "Goal") {
    return (
      <div className="w-[22px] h-[22px] rounded-full bg-text-primary/[0.08] flex items-center justify-center shrink-0">
        <GoalIcon
          size={16}
          label={event.is_own_goal ? "Own goal" : "Goal"}
          className={event.is_own_goal ? "text-red-400/85" : "text-text-primary/80"}
        />
      </div>
    );
  }
  if (event.event_type === "Card") {
    return (
      <div className="flex h-[22px] items-center shrink-0">
        <CardIcon cardType={event.card_type} />
      </div>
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
      <div className="flex h-[22px] min-w-0 flex flex-col justify-center items-center gap-1">
        <PlayerLink name={event.player_name} slug={event.player_slug} base={base} />
        {event.is_own_goal && (
          <span className="shrink-0 text-[10px] font-mono font-bold text-red-400/85">(OG)</span>
        )}
      </div>
    );
  }
  if (event.event_type === "Card") {
    return (
      <div className="flex h-[22px] min-w-0 items-center">
        <PlayerLink name={event.player_name} slug={event.player_slug} base={base} />
      </div>
    );
  }
  // Substitution: ON player (green) and OFF player (red), one per line.
  // Arrow sits in a fixed-width box so the player-name column lines up
  // perfectly between the two stacked rows regardless of glyph metrics.
  // Mirror across the centre: home shows [name  ▲], away shows [▲  name].
  const onArrow = (
    <span className="inline-block w-3 shrink-0 text-center text-[#4ADE80]/85 text-[10px] font-mono font-bold leading-none">
      ▲
    </span>
  );
  const offArrow = (
    <span className="inline-block w-3 shrink-0 text-center text-[#F87171]/85 text-[10px] font-mono font-bold leading-none">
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
    // First line sits in the same 22px lane as the centre dot so ▲ lines up with it.
    <div className={`flex min-w-0 max-w-full flex-col ${side === "home" ? "items-end" : "items-start"}`}>
      <div className="flex h-[22px] min-w-0 max-w-full items-center gap-1">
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
        <div className="flex h-[20px] min-w-0 max-w-full items-center gap-1">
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

  // Header chips: one per event kind that actually happened. A second yellow is
  // its own chip, not folded into yellows or reds.
  const countWhere = (pred: (e: MatchKeyEvent) => boolean) => filtered.filter(pred).length;
  const isCard = (type: MatchKeyEvent["card_type"]) => (e: MatchKeyEvent) =>
    e.event_type === "Card" && e.card_type === type;
  const summary = [
    {
      label: "Goals",
      count: countWhere((e) => e.event_type === "Goal" && !e.is_own_goal),
      icon: <GoalIcon size={14} className="text-text-primary/80" />,
    },
    {
      label: "Own goals",
      count: countWhere((e) => e.event_type === "Goal" && e.is_own_goal),
      icon: <GoalIcon size={14} label="Own goal" className="text-red-400/85" />,
    },
    { label: "Yellow cards", count: countWhere(isCard("Yellow")), icon: <CardIcon cardType="Yellow" /> },
    {
      label: "Second yellow cards",
      count: countWhere(isCard("SecondYellow")),
      icon: <CardIcon cardType="SecondYellow" />,
    },
    { label: "Red cards", count: countWhere(isCard("Red")), icon: <CardIcon cardType="Red" /> },
  ].filter((s) => s.count > 0);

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
      <div
        key={key}
        className="flex items-start gap-0 min-h-[36px] py-1 rounded-md transition-colors duration-200"
      >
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
        <div className="w-[52px] shrink-0 flex flex-col items-center relative">
          {/* 22px lane shared with the icons and each event's first line, so
              the dot sits on their centre line whatever the event type. */}
          <div className="flex h-[22px] items-center">
            <div
              className="w-[7px] h-[7px] rounded-full border-2 relative z-10"
              style={{
                borderColor: `${teamColour}80`,
                background: event.event_type === "Goal" ? `${teamColour}CC` : "#0a0a0f",
              }}
            />
          </div>
          <span className="font-mono text-[12px] leading-none font-semibold text-text-primary/50 whitespace-nowrap">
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

      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="font-mono text-[12px] font-bold uppercase tracking-[2px] text-text-primary/35">
          Key Events
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {summary.map(({ label, count, icon }) => (
            <span
              key={label}
              title={label}
              className="inline-flex items-center gap-1.5 rounded-full border border-text-primary/[0.05] bg-text-primary/[0.03] py-0.5 pl-1.5 pr-2"
            >
              <span aria-hidden className="flex h-[22px] items-center justify-center [&>div]:scale-[0.8]">{icon}</span>
              <span className="font-mono text-[12px] font-semibold tabular-nums text-text-primary/60">
                {count}
              </span>
              <span className="sr-only">{label}</span>
            </span>
          ))}
        </div>
      </div>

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
