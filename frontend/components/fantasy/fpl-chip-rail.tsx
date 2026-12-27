import { ChevronsUp, Crown, Shuffle, Zap, type LucideIcon } from "lucide-react";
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
 *   available  in its window, unplayed   → "Available until GW19"
 *   used       played, in THIS window    → "Played GW8"
 *   upcoming   window has not started    → "Back from GW20"
 *   expired    window closed unplayed    → "Expired after GW19"
 *
 * `expired` is the one that is easy to miss and embarrassing to get wrong:
 * collapsing it into `available` would offer the user a chip they can no longer
 * play, and collapsing it into `used` would claim they played it.
 *
 * A FIFTH LOOK, NOT A FIFTH STATE: the chip switched on for the gameweek being
 * viewed is a `used` chip whose `usedInEvent` is that gameweek, and it renders
 * as a FILLED tile in its own colour. It is matched on the event as well as the
 * name, because a manager on their second Wildcard has two `used` wildcards and
 * only one of them is this week's.
 *
 * EACH CHIP HAS ITS OWN ACCENT AND GLYPH, and both are restrained on purpose.
 * Four chips in four greys made the rail a row of labels to be read one by one;
 * a hue per chip lets a manager find "is my Free Hit still there" by colour
 * after the first visit. The hue lives on the glyph and a hairline border, not
 * on the tile — the filled tile is reserved for the active chip, so it is the
 * only loud thing in the rail. The brand coral is not one of the four: it means
 * "active or important" across this page, and a chip being merely available is
 * neither.
 *
 * SPENT CHIPS KEEP FULL-CONTRAST TEXT. They used to sit at `opacity-55`, which
 * took the WORDS down with the tile — "Played GW8" is exactly the fact a
 * manager comes here to check, and it was the least legible thing in the rail.
 * Now the glyph goes grey and the status word carries the state.
 *
 * NOTHING HERE IS A BUTTON. Chips are played on FPL, and we have no
 * authenticated write path — so these are `<li>` elements, not controls. Same
 * reasoning as the absent transfer arrows on the player card.
 *
 * COMPACT BY CONTAINER, NOT BY VIEWPORT. On a desktop this sits at the top of
 * the column beside the pitch, whose width is the page minus a pitch sized by
 * viewport HEIGHT — so the rail measures itself. From 1200px of rail both
 * halves sit in one row of eight; from 560px the halves stack as two rows of
 * four; below that each half is two by two. The breakpoints are where "Triple
 * Captain" stops truncating, not round numbers.
 */

interface ChipLook {
  Icon: LucideIcon;
  /** Glyph colour on the quiet tile. */
  glyph: string;
  /** The glyph's own square, and the tile's hairline. */
  wash: string;
  /** The active tile: fill and the text that sits on it. */
  filled: string;
}

/* Light-mode glyphs sit at -700 and dark at -300 so both clear 3:1 against
   their surface; the filled tiles use a fixed shade whose own text clears
   4.5:1 in either theme, since the fill does not change with the theme. */
const LOOKS: Record<string, ChipLook> = {
  wildcard: {
    Icon: Shuffle,
    glyph: "text-violet-700 dark:text-violet-300",
    wash: "bg-violet-500/12 border-violet-500/25",
    filled: "border-violet-600 bg-violet-600 text-white",
  },
  freehit: {
    Icon: Zap,
    glyph: "text-sky-700 dark:text-sky-300",
    wash: "bg-sky-500/12 border-sky-500/25",
    filled: "border-sky-700 bg-sky-700 text-white",
  },
  bboost: {
    Icon: ChevronsUp,
    glyph: "text-emerald-700 dark:text-emerald-300",
    wash: "bg-emerald-500/12 border-emerald-500/25",
    filled: "border-emerald-700 bg-emerald-700 text-white",
  },
  "3xc": {
    Icon: Crown,
    glyph: "text-amber-700 dark:text-amber-300",
    wash: "bg-amber-500/12 border-amber-500/25",
    filled: "border-amber-400 bg-amber-400 text-[#1A1819]",
  },
};

/** A chip FPL adds mid-season still renders — neutral, and with a glyph. */
const FALLBACK_LOOK: ChipLook = {
  Icon: Zap,
  glyph: "text-text-primary/70",
  wash: "bg-text-primary/[0.05] border-text-primary/10",
  filled: "border-text-primary bg-text-primary text-bg-primary",
};

/** The half a chip belongs to, spelled out. */
function halfLabel(half: 1 | 2): string {
  return half === 1 ? "1st half" : "2nd half";
}

function statusNote(chip: FplChipState, isActive: boolean): string {
  if (isActive) return "Active this gameweek";
  switch (chip.status) {
    case "used":
      return `Played GW${chip.usedInEvent}`;
    case "upcoming":
      return `Back from GW${chip.startEvent}`;
    case "expired":
      return `Expired after GW${chip.stopEvent}`;
    default:
      return `Available until GW${chip.stopEvent}`;
  }
}

function ChipTile({ chip, isActive }: { chip: FplChipState; isActive: boolean }) {
  const look = LOOKS[chip.name] ?? FALLBACK_LOOK;
  const available = chip.status === "available";
  const { Icon } = look;

  // Three looks: filled (this week's chip), accented (still yours to play),
  // and quiet (spent, expired or not yet open). Only the glyph changes for the
  // last — the words stay at reading contrast.
  const tile = isActive
    ? look.filled
    : available
      ? `border-text-primary/[0.10] bg-text-primary/[0.03]`
      : "border-text-primary/[0.06] bg-transparent";

  const glyphBox = isActive
    ? "bg-black/15 border-transparent"
    : available
      ? look.wash
      : "bg-text-primary/[0.04] border-text-primary/[0.06]";

  const glyphColour = isActive
    ? "text-current"
    : available
      ? look.glyph
      : "text-text-primary/50";

  return (
    <li
      title={`${chip.label} · ${halfLabel(chip.half)} · GW${chip.startEvent}–${chip.stopEvent}`}
      className={`flex min-w-0 items-center gap-2.5 rounded-[10px] border px-2.5 py-2 ${tile}`}
    >
      <span
        aria-hidden="true"
        className={`flex size-7 shrink-0 items-center justify-center rounded-[8px] border ${glyphBox}`}
      >
        <Icon className={`size-4 ${glyphColour}`} strokeWidth={2.25} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span
          className={`truncate text-label-medium ${
            isActive ? "" : "text-text-primary/90"
          }`}
        >
          {chip.label}
        </span>
        <span
          className={`truncate ${
            isActive ? "text-label-small opacity-90" : "text-body-small text-text-primary/60"
          }`}
        >
          {statusNote(chip, isActive)}
        </span>
      </span>
    </li>
  );
}

/**
 * The desktop left aside's version: the CURRENT half only, one line per chip.
 *
 * NO FRAME OF ITS OWN. It is the last group in the "Before the deadline"
 * panel (`aside/fpl-deadline-card.tsx`), under the bank.
 *
 * THE OTHER HALF IS LEFT OUT ON PURPOSE. In that panel the question is
 * "what can I still play", and that is only ever about the half you are in —
 * the other half's four chips are either spent history or not yet open. The
 * full rail still renders both on a phone.
 *
 * Same states and same words as the tiles (`statusNote`), so the two surfaces
 * cannot describe one chip two ways. Still `<li>`s, never buttons.
 */
function ChipList({
  chips,
  activeChip,
  gameweek,
}: {
  chips: FplChipState[];
  activeChip: string | null;
  gameweek: number;
}) {
  // The half containing the viewed gameweek; the first half before GW1 data.
  const half: 1 | 2 =
    chips.find(
      (c) => c.half === 2 && gameweek >= c.startEvent && gameweek <= c.stopEvent,
    ) !== undefined
      ? 2
      : 1;
  const inHalf = chips.filter((c) => c.half === half);
  if (inHalf.length === 0) return null;

  return (
    <section aria-label="Chips">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-label-medium text-text-primary">Chips</h3>
        <span className="text-body-small text-text-primary/65">
          {halfLabel(half)}
        </span>
      </div>
      <ul className="mt-1">
        {inHalf.map((chip) => {
          const look = LOOKS[chip.name] ?? FALLBACK_LOOK;
          const { Icon } = look;
          const isActive =
            chip.name === activeChip &&
            chip.status === "used" &&
            chip.usedInEvent === gameweek;
          const available = chip.status === "available";
          return (
            <li
              key={chip.chipId}
              title={`${chip.label} · ${halfLabel(chip.half)} · GW${chip.startEvent}–${chip.stopEvent}`}
              className="flex min-h-9 items-center gap-2.5"
            >
              <Icon
                aria-hidden="true"
                className={`size-4 shrink-0 ${
                  isActive || available ? look.glyph : "text-text-primary/45"
                }`}
                strokeWidth={2.25}
              />
              <span
                className={`min-w-0 flex-1 truncate text-body-medium ${
                  isActive || available ? "text-text-primary" : "text-text-primary/70"
                }`}
              >
                {chip.label}
              </span>
              <span
                className={`shrink-0 ${
                  isActive
                    ? "text-label-small text-orange-700 dark:text-orange-400"
                    : available
                      ? "text-stat-xs text-emerald-700 dark:text-result-win"
                      : "text-stat-xs text-text-primary/65"
                }`}
              >
                {isActive
                  ? "Active"
                  : chip.status === "available"
                    ? `Until GW${chip.stopEvent}`
                    : chip.status === "used"
                      ? `Played GW${chip.usedInEvent}`
                      : chip.status === "upcoming"
                        ? `From GW${chip.startEvent}`
                        : `Expired GW${chip.stopEvent}`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A chip's name in its own colour and glyph, for a heading beside it. */
export function FplChipBadge({ name, label }: { name: string; label: string }) {
  const { Icon, glyph, wash } = LOOKS[name] ?? FALLBACK_LOOK;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-label-small ${wash} ${glyph}`}
    >
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
      {label}
    </span>
  );
}

export function FplChipRail({
  chips,
  activeChip,
  gameweek,
  variant = "rail",
}: {
  chips: FplChipState[];
  /** The chip switched on for the gameweek being viewed, if any. */
  activeChip: string | null;
  /** The gameweek being viewed — what "active" is matched against. */
  gameweek: number;
  /** `"list"` is the desktop left aside's one-line-per-chip list, unframed. */
  variant?: "rail" | "list";
}) {
  if (chips.length === 0) return null;
  if (variant === "list") {
    return <ChipList chips={chips} activeChip={activeChip} gameweek={gameweek} />;
  }

  // Grouped by half so the rail reads as two sets of four rather than eight
  // things in a line — which is what it is, and is why "used" can sit next to
  // "upcoming" for the same chip name without looking like a contradiction.
  const halves: Array<1 | 2> = [1, 2];

  return (
    <section
      aria-label="Chips"
      className="@container rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3"
    >
      <h2 className="mb-2 text-eyebrow text-text-primary/55">
        Chips
      </h2>

      <div className="grid gap-x-4 gap-y-3 @[1200px]:grid-cols-2">
        {halves.map((half) => {
          const inHalf = chips.filter((c) => c.half === half);
          if (inHalf.length === 0) return null;
          return (
            <div key={half}>
              <p className="mb-1.5 text-eyebrow text-text-primary/50">
                {halfLabel(half)}
              </p>
              <ul className="grid grid-cols-2 gap-2 @[560px]:grid-cols-4">
                {inHalf.map((chip) => (
                  <ChipTile
                    key={chip.chipId}
                    chip={chip}
                    isActive={
                      chip.name === activeChip &&
                      chip.status === "used" &&
                      chip.usedInEvent === gameweek
                    }
                  />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
