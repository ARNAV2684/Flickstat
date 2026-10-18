import { Check, Lock } from "lucide-react";
import type { FplChipState } from "@/lib/queries/fpl-team";

/**
 * The chips, and what has happened to each.
 *
 * FOUR STATES, NOT TWO, AND THE REASON IS THE SEASON'S TWO HALVES. Every chip
 * exists twice — once for GW1/2–19 and once for GW20–38 — so a wildcard played
 * in GW8 is spent for the first half and comes back at GW20. Availability is a
 * property of the (chip, window) pair, never of the name, and a rail that dims
 * by name alone is wrong for half the season. See migration 0117.
 *
 *   available  in its window, unplayed
 *   used       played, in THIS window — the gameweek is shown
 *   upcoming   window has not started (a second-half chip before GW20)
 *   expired    window closed unplayed — a first-half wildcard is simply gone
 *
 * `expired` is the one that is easy to miss and embarrassing to get wrong:
 * collapsing it into `available` would offer the user a chip they can no longer
 * play, and collapsing it into `used` would claim they played it.
 *
 * NOTHING HERE IS A BUTTON. Chips are played on FPL, and we have no
 * authenticated write path — so these are `<li>` elements, not controls. Same
 * reasoning as the absent transfer arrows on the player card.
 *
 * Every state is carried by an icon or text as well as by opacity, so the rail
 * does not depend on colour or dimming alone to be read.
 */

/** The half a chip belongs to, spelled out. */
function halfLabel(half: 1 | 2): string {
  return half === 1 ? "1st half" : "2nd half";
}

function statusNote(chip: FplChipState): string {
  switch (chip.status) {
    case "used":
      return `Played GW${chip.usedInEvent}`;
    case "upcoming":
      return `From GW${chip.startEvent}`;
    case "expired":
      return `Expired GW${chip.stopEvent}`;
    default:
      return `To GW${chip.stopEvent}`;
  }
}

function ChipTile({ chip }: { chip: FplChipState }) {
  const dimmed = chip.status !== "available";

  return (
    <li
      title={`${chip.label} · ${halfLabel(chip.half)} · GW${chip.startEvent}–${chip.stopEvent}`}
      className={`flex min-w-0 flex-col gap-1 rounded-[10px] border px-3 py-2.5 ${
        chip.status === "available"
          ? "border-text-primary/[0.10] bg-text-primary/[0.03]"
          : "border-text-primary/[0.05] bg-text-primary/[0.012]"
      } ${dimmed ? "opacity-55" : ""}`}
    >
      <span className="flex items-center gap-1.5">
        {chip.status === "used" && (
          <Check aria-hidden="true" className="size-3.5 shrink-0 text-result-win" />
        )}
        {chip.status === "upcoming" && (
          <Lock aria-hidden="true" className="size-3 shrink-0 text-text-primary/40" />
        )}
        <span
          className={`truncate text-[13px] font-semibold ${
            chip.status === "expired"
              ? "text-text-primary/45 line-through decoration-text-primary/30"
              : "text-text-primary/85"
          }`}
        >
          {chip.label}
        </span>
      </span>
      <span className="font-mono text-[10.5px] font-bold uppercase tracking-[1px] text-text-primary/35">
        {statusNote(chip)}
      </span>
    </li>
  );
}

export function FplChipRail({
  chips,
  activeChip,
}: {
  chips: FplChipState[];
  /** The chip switched on for the gameweek being viewed, if any. */
  activeChip: string | null;
}) {
  if (chips.length === 0) return null;

  const active = activeChip ? chips.find((c) => c.name === activeChip) : null;

  // Grouped by half so the rail reads as two sets of four rather than eight
  // things in a line — which is what it is, and is why "used" can sit next to
  // "upcoming" for the same chip name without looking like a contradiction.
  const halves: Array<1 | 2> = [1, 2];

  return (
    <section
      aria-label="Chips"
      className="rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-4 md:px-6"
    >
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
        <h2 className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
          Chips
        </h2>
        {active && (
          <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-orange-500">
            {active.label} active
          </span>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {halves.map((half) => {
          const inHalf = chips.filter((c) => c.half === half);
          if (inHalf.length === 0) return null;
          return (
            <div key={half}>
              <p className="mb-2 font-mono text-[10.5px] font-bold uppercase tracking-[1px] text-text-primary/25">
                {halfLabel(half)}
              </p>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {inHalf.map((chip) => (
                  <ChipTile key={chip.chipId} chip={chip} />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
