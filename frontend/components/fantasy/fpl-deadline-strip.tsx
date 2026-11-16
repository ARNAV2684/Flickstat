"use client";

import { ArrowRight, Clock, TriangleAlert } from "lucide-react";
import { useFplDeadline, type FplDeadlineView } from "./fpl-deadline";
import { useFplSelection } from "./replacements/selection-context";
import type { FplFlaggedStarter } from "./fpl-squad-signals";

/**
 * What the manager has to act on before the next deadline, in one line under
 * the summary bar.
 *
 * WHY IT EXISTS. The countdown used to render only in the `not_locked` state —
 * the one screen where there is no squad to look at. On the normal page, the
 * one people actually open on a Friday night, the next deadline was nowhere,
 * and it is the single fact that decides whether anything else here is
 * actionable.
 *
 * FOUR THINGS, ALL ABOUT "WHAT CAN I STILL DO":
 *
 *   deadline   the countdown, plus the local date and time it lands on
 *   bank       what a transfer can spend
 *   chips      the one switched on, or how many are left to play
 *   flagged    starters with a status or a sub-100 chance of playing — and a
 *              button that opens the first of them in the dossier
 *
 * FREE TRANSFERS ARE NOT HERE, AND THAT IS NOT AN OVERSIGHT. The public API
 * does not state them, and counting them is wrong in four ways — see the
 * docblock on `fpl-transfers-panel.tsx`. A number we would have to guess at is
 * worse than no number on a strip people act on.
 *
 * CALM UNTIL IT MATTERS. The strip is the same quiet card as everything else
 * for most of the week. Under 24 hours it turns amber; under two it turns
 * coral, the page's "important" colour. Colour is never the only signal — the
 * label beside the countdown says "under 24 hours" / "under 2 hours" in words.
 *
 * A CLIENT COMPONENT FOR TWO REASONS: the countdown ticks on the viewer's
 * clock (see `useFplDeadline` — a server-rendered countdown would be frozen in
 * a cache entry), and the flagged button writes to the selection, which is
 * client state. It is handed only plain values — no squad — so it costs a few
 * hundred bytes.
 */

const HOUR = 3_600_000;

type Urgency = "calm" | "soon" | "urgent";

function urgencyFor(msLeft: number | null): Urgency {
  if (msLeft === null) return "calm";
  if (msLeft < 2 * HOUR) return "urgent";
  if (msLeft < 24 * HOUR) return "soon";
  return "calm";
}

const BOX: Record<Urgency, string> = {
  calm: "border-text-primary/[0.06] bg-text-primary/[0.015]",
  soon: "border-amber-500/40 bg-amber-500/[0.06]",
  urgent: "border-orange-500/50 bg-orange-500/[0.07]",
};

/* Light mode reads the -700 shades because the 400s are under 3:1 on a
   near-white surface; dark mode takes the brighter end for the same reason. */
const FIGURE: Record<Urgency, string> = {
  calm: "text-text-primary/90",
  soon: "text-amber-700 dark:text-amber-300",
  urgent: "text-orange-700 dark:text-orange-400",
};

const URGENCY_WORDS: Record<Urgency, string | null> = {
  calm: null,
  soon: "Under 24 hours",
  urgent: "Under 2 hours",
};

const pad = (n: number) => n.toString().padStart(2, "0");

/** Small mono label over a figure — the house data-label pairing. */
function Fact({
  label,
  children,
  title,
}: {
  label: string;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1" title={title}>
      <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
        {label}
      </span>
      <span className="font-mono text-[14px] font-semibold leading-none tabular-nums text-text-primary/90">
        {children}
      </span>
    </div>
  );
}

function Countdown({
  name,
  view,
  urgency,
}: {
  name: string;
  /** Null before mount — see `useFplDeadline`. */
  view: FplDeadlineView | null;
  urgency: Urgency;
}) {
  const t = view?.t;
  const words = URGENCY_WORDS[urgency];

  // The deadline passed while the page sat open. The squad above is now last
  // week's, and the next one is a refresh away — say so instead of "0h 00m".
  if (view && t === null) {
    return (
      <div className="flex items-center gap-2.5">
        <Clock aria-hidden="true" className="size-4 shrink-0 text-orange-500" />
        <p className="text-[14px] font-semibold text-orange-700 dark:text-orange-400">
          {name} deadline has passed — refresh for the new squad.
        </p>
      </div>
    );
  }

  // Seconds only inside the last day: a ticking seconds column on a Tuesday
  // is motion with nothing to say.
  const figure = !t
    ? "--d --h --m"
    : t.days > 0
      ? `${t.days}d ${pad(t.hours)}h ${pad(t.mins)}m`
      : `${pad(t.hours)}h ${pad(t.mins)}m ${pad(t.secs)}s`;

  return (
    <div className="flex min-w-0 items-center gap-3" data-urgency={urgency}>
      <Clock
        aria-hidden="true"
        className={`size-5 shrink-0 ${urgency === "calm" ? "text-text-primary/55" : FIGURE[urgency]}`}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
          {name} deadline
          {words && <span className={`ml-2 ${FIGURE[urgency]}`}>· {words}</span>}
        </span>
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {/* Fixed min-width in `ch`, so the line does not shuffle sideways
              as "--" fills in or a digit narrows. */}
          <span
            className={`min-w-[11ch] font-mono text-[17px] font-bold leading-none tabular-nums transition-colors duration-200 ease-out motion-reduce:transition-none ${FIGURE[urgency]}`}
          >
            {figure}
          </span>
          {/* The VIEWER's local time — see `FplDeadline` for why a countdown
              alone does not survive the page being left open. */}
          <span className="font-mono text-[12px] tabular-nums text-text-primary/60">
            {view?.absolute ?? ""}
          </span>
        </span>
      </div>
    </div>
  );
}

/**
 * The countdown alone, boxed — the summary bar's right-hand slot at `lg`+.
 *
 * On a desktop the strip's other three facts moved: the bank and the flagged
 * starters to the left aside's "Before the deadline" card, the chips to the
 * aside's chip list. What is left is the one fact that decides whether the
 * rest of the page is actionable, so it sits in the header where it is seen
 * first. Same clock, same thresholds and same colours as the strip — this is
 * the strip's own `Countdown`, not a second implementation of it.
 */
export function FplDeadlineBox({
  nextDeadline,
}: {
  nextDeadline: { name: string; deadline: string } | null;
}) {
  const view = useFplDeadline(nextDeadline?.deadline ?? "");
  if (!nextDeadline) return null;
  const urgency = urgencyFor(view ? view.msLeft : null);
  return (
    <section
      aria-label="Next deadline"
      className={`rounded-[12px] border px-4 py-2.5 transition-colors duration-200 ease-out motion-reduce:transition-none ${BOX[urgency]}`}
    >
      <Countdown name={nextDeadline.name} view={view} urgency={urgency} />
    </section>
  );
}

export function FplDeadlineStrip({
  nextDeadline,
  bank,
  activeChipLabel,
  chipsAvailable,
  flagged,
}: {
  /** Null once the season is over — the countdown is left out entirely. */
  nextDeadline: { name: string; deadline: string } | null;
  /** In the bank, £m. */
  bank: number;
  /** The chip switched on for the gameweek being viewed, by display name. */
  activeChipLabel: string | null;
  /** How many chips are still in their window and unplayed. */
  chipsAvailable: number;
  /** Flagged starters in pitch order. See `flaggedStarters`. */
  flagged: FplFlaggedStarter[];
}) {
  const { selectedElementId, toggle } = useFplSelection();

  // ONE PRESS, ONE PLAYER, AND THE NEXT PRESS MOVES ON. The first press opens
  // the first flagged starter; pressing again while one of them is open steps
  // to the next, wrapping round. Calling `toggle` on the player already open
  // would CLOSE him — the opposite of what a button labelled "flagged →" says
  // it does — so that case is routed to the next one instead.
  const openNextFlagged = () => {
    if (flagged.length === 0) return;
    const at = flagged.findIndex((f) => f.elementId === selectedElementId);
    const next = flagged[(at + 1) % flagged.length];
    if (next.elementId !== selectedElementId) toggle(next.elementId);
  };

  // Read here rather than inside `Countdown`, because the BOX colour follows
  // the countdown too — one timer, handed down, instead of two that could
  // tick either side of the 24-hour line a frame apart.
  const view = useFplDeadline(nextDeadline?.deadline ?? "");
  const urgency = nextDeadline ? urgencyFor(view ? view.msLeft : null) : "calm";

  const chips = activeChipLabel
    ? `${activeChipLabel} active`
    : chipsAvailable === 0
      ? "All played"
      : `${chipsAvailable} available`;

  return (
    <section
      aria-label="Before the deadline"
      className={`mt-3 rounded-[14px] border px-4 py-3 transition-colors duration-200 ease-out motion-reduce:transition-none md:px-6 ${BOX[urgency]}`}
    >
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        {nextDeadline && (
          <Countdown name={nextDeadline.name} view={view} urgency={urgency} />
        )}

        <Fact label="Bank" title="Money in the bank, available for transfers">
          £{bank.toFixed(1)}m
        </Fact>

        <Fact label="Chips">
          {/* The active chip is the one "active" state this strip has, so it
              alone takes the accent. */}
          <span className={activeChipLabel ? "text-orange-700 dark:text-orange-400" : undefined}>
            {chips}
          </span>
        </Fact>

        {flagged.length > 0 && (
          <button
            type="button"
            onClick={openNextFlagged}
            title={flagged.map((f) => f.name).join(", ")}
            className="group inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[10px] border border-amber-500/35 bg-amber-500/[0.08] px-3 text-[14px] font-semibold text-text-primary/90 transition-colors duration-150 ease-out hover:border-amber-500/60 hover:bg-amber-500/[0.14] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none sm:ml-auto"
          >
            <TriangleAlert
              aria-hidden="true"
              className="size-4 shrink-0 text-amber-700 dark:text-amber-300"
            />
            <span>
              <span className="font-mono tabular-nums">{flagged.length}</span>{" "}
              flagged in your XI
            </span>
            <ArrowRight
              aria-hidden="true"
              className="size-4 shrink-0 transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
            />
          </button>
        )}
      </div>
    </section>
  );
}
