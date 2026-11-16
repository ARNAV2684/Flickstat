import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import type { FplSquad } from "@/lib/queries/fpl-team";
import { FplLiveFigure } from "./fpl-live-figure";

/**
 * The summary bar above the pitch.
 *
 * ONE HERO, FOUR SUPPORTING FIGURES. It used to be six equal mono stats in a
 * row, which made the page's most-read number — this gameweek's points — the
 * same weight as the team value beside it. The gameweek score is now the hero
 * at 36px, with how it compares to the average directly beneath it, because
 * "78" means nothing and "78, 17 above average" is how a manager reads their
 * week. Total, the two ranks and team value follow at 14px.
 *
 * THE BANK MOVED TO THE DEADLINE STRIP directly below. It is a "what can I
 * still do" figure, the same kind as the countdown and the chips, and showing
 * it in both places would be two copies of one number a few pixels apart. Its
 * breakdown (squad cost + bank = team value) lives on the team value's title.
 *
 * Mono numbers under mono micro-labels, the house data-label pattern from
 * `manager-id-form.tsx`. 11px is reserved for those labels, at no less than
 * 55% ink; every value stays at 12px or above, per the no-tiny-text rule in
 * frontend/CLAUDE.md.
 *
 * EVERY SIGNED NUMBER CARRIES A WORD. Three red minus figures can sit near the
 * hero — a transfer hit, a below-average score, a rank drop — and the
 * transfers panel's docblock records that collision being found by
 * screenshot. So the hit reads "−4 hit", the comparison reads "vs average",
 * and the rank chip has an arrow and a title. None is ever a bare glyph.
 *
 * MOVEMENT IS NOT COLOUR ALONE. The value delta and the rank chip each carry
 * an arrow, a sign, and a colour — three signals for one fact — because
 * "don't convey information by colour alone" is the highest-severity
 * accessibility rule in the house UX set, and a red/green number is the
 * textbook violation of it.
 *
 * A NULL DELTA RENDERS NOTHING. There is no previous gameweek to compare
 * against in GW1, or for a manager who joined late. A flat `0.0` there would
 * assert "your value did not change", which we do not know — absence is the
 * honest rendering. The rank chip follows the same rule.
 *
 * LIVE IS AN EDGE AND A COUNT, NOT A LIGHT SHOW. While matches are in play
 * the bar's border goes green, the label reads "Live points", and the hero
 * counts up when a refresh moves it (`FplLiveFigure`). That and the pulsing
 * dot are the only motion here.
 *
 * MONEY IS FORMATTED HERE, ONCE. `FplSquadSummary` holds plain numbers in £m,
 * so `£{teamValue}` renders `£100.7` but `£{bank}` renders `£0` rather than
 * `£0.0`. Every money figure goes through `money()`.
 */

function money(v: number): string {
  return `£${v.toFixed(1)}m`;
}

function rank(v: number | null): string {
  return v === null ? "—" : v.toLocaleString("en-GB");
}

/** 1,234,567 → "1.2M", 45,210 → "45k". A movement, so magnitude is enough. */
function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  return n.toLocaleString("en-GB");
}

/* Green and red at the -700 end in light mode: the result tokens are tuned
   for the dark surface and sit under 3:1 on near-white at this size. */
const UP = "text-emerald-700 dark:text-result-win";
const DOWN = "text-red-700 dark:text-result-loss";
const FLAT = "text-text-primary/60";

function Stat({
  label,
  value,
  title,
  children,
}: {
  label: string;
  value?: string;
  title?: string;
  children?: React.ReactNode;
}) {
  return (
    // `shrink-0` is for the mobile strip, where this is a flex item and would
    // otherwise be squeezed until "Overall rank" wraps mid-word. Grid items
    // ignore `flex-shrink`, so it is inert at `lg` and needs no variant.
    <div className="flex shrink-0 flex-col gap-1.5" title={title}>
      <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
        {label}
      </span>
      <span className="flex items-baseline font-mono text-[14px] font-semibold leading-none tabular-nums text-text-primary/90">
        {children ?? value}
      </span>
    </div>
  );
}

function ValueDelta({ delta }: { delta: number | null }) {
  if (delta === null) return null;
  const rising = delta > 0;
  const flat = delta === 0;
  const Icon = flat ? ArrowRight : rising ? ArrowUp : ArrowDown;
  return (
    <span
      className={`ml-1.5 inline-flex items-center gap-0.5 text-[12px] font-bold ${
        flat ? FLAT : rising ? UP : DOWN
      }`}
      title={
        flat
          ? "Unchanged since last gameweek"
          : `${rising ? "Up" : "Down"} £${Math.abs(delta).toFixed(1)}m since last gameweek`
      }
    >
      <Icon aria-hidden="true" className="size-3" strokeWidth={2.75} />
      <span>
        {rising ? "+" : flat ? "" : "−"}
        {Math.abs(delta).toFixed(1)}
      </span>
    </span>
  );
}

/**
 * Overall-rank movement since the previous gameweek, as a small chip.
 *
 * A LOWER RANK IS BETTER, so "up" is the number FALLING. The chip speaks in
 * places gained or lost — `+45k` with an up arrow for a climb — because that
 * is how FPL managers say it, and a "−45k" in green for an improvement would
 * be the sign and the colour disagreeing.
 */
function RankMove({
  current,
  previous,
}: {
  current: number | null;
  previous: number | null;
}) {
  if (current === null || previous === null) return null;
  const gained = previous - current;

  if (gained === 0) {
    return (
      <span
        title="Same overall rank as last gameweek"
        className={`ml-2 inline-flex items-center gap-0.5 rounded-full bg-text-primary/[0.06] px-1.5 py-0.5 text-[12px] font-bold ${FLAT}`}
      >
        <ArrowRight aria-hidden="true" className="size-3" strokeWidth={2.75} />
        <span>0</span>
      </span>
    );
  }

  const up = gained > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  const places = Math.abs(gained);
  return (
    <span
      title={`${up ? "Up" : "Down"} ${places.toLocaleString("en-GB")} places since last gameweek (was ${previous.toLocaleString("en-GB")})`}
      aria-label={`${up ? "Up" : "Down"} ${places.toLocaleString("en-GB")} places`}
      className={`ml-2 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[12px] font-bold ${
        up ? `bg-result-win/12 ${UP}` : `bg-result-loss/12 ${DOWN}`
      }`}
    >
      <Icon aria-hidden="true" className="size-3" strokeWidth={2.75} />
      <span>
        {up ? "+" : "−"}
        {compact(places)}
      </span>
    </span>
  );
}

export function FplManagerBar({
  squad,
  deadline,
}: {
  squad: FplSquad;
  /**
   * The countdown box, shown at the bar's right from `lg` up. A slot rather
   * than rendered here because it is a client component that ticks, and this
   * bar is a server component that should stay one. Below `lg` the deadline
   * strip under the bar carries it instead.
   */
  deadline?: React.ReactNode;
}) {
  const { summary, entry, gameweek } = squad;
  const hit = summary.transfersCost > 0;
  // Matches are being played: somebody has taken the field and FPL has not
  // signed the gameweek off yet. `finished` alone is not enough — it flips
  // before bonus is confirmed, and the numbers still move in that window.
  const live = summary.hasLivePoints && !gameweek.data_checked;
  const pending = summary.provisionalBonusPoints;

  // Only meaningful once there is an average to be above or below. Null before
  // a gameweek starts, and 0 is a real value there rather than a missing one.
  // Same arithmetic as the gameweek panel's own row, so the two never differ.
  const average = gameweek.average_entry_score;
  const vsAverage = average === null ? null : summary.gameweekPoints - average;

  return (
    <section
      aria-label="Team summary"
      className={`rounded-[14px] border px-4 py-4 transition-colors duration-200 ease-out motion-reduce:transition-none md:px-6 ${
        live
          ? "border-result-win/40 bg-result-win/[0.025]"
          : "border-text-primary/[0.06] bg-text-primary/[0.015]"
      }`}
    >
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-[21px] font-black tracking-tight text-text-primary/90 md:text-[24px]">
          {entry.name}
        </h1>
        <span className="text-[13px] text-text-primary/60">
          {entry.player_first_name} {entry.player_last_name}
        </span>
        <span className="ml-auto flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/60">
          {live && (
            // A pulsing dot is the one place animation earns its keep here: it
            // says the numbers below will change on their own, which is the
            // difference between this page and a scorecard.
            <span className="flex items-center gap-1.5 text-emerald-700 dark:text-result-win">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-result-win motion-safe:animate-pulse"
              />
              Live
            </span>
          )}
          {gameweek.name}
        </span>
      </div>

      {/* HERO LEFT, SUPPORT RIGHT AT `lg`; STACKED BELOW IT. On a phone the
          hero keeps its own line and the four supporting figures become one
          horizontally scrolling row — about 52px, against the three rows the
          old two-column grid cost above a pitch that already runs past the
          fold. Horizontal scrolling is the right gesture for a strip of
          peers with no ranking between them, which is what the four are once
          the hero has been lifted out.

          `hide-scrollbar` is the house utility from globals.css. A visible
          scrollbar under four numbers reads as a broken layout rather than as
          an affordance, and iOS draws one only while scrolling anyway. */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-12">
        <div
          className="shrink-0"
          title={[
            hit ? `Includes a −${summary.transfersCost} hit for transfers` : "",
            pending > 0
              ? `${pending} more from bonus FPL has not awarded yet, projected from BPS`
              : "",
          ]
            .filter(Boolean)
            .join(". ") || undefined}
        >
          <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
            {live ? "Live points" : "GW points"}
          </span>
          <div className="mt-1.5 flex items-baseline gap-2.5">
            <FplLiveFigure
              value={summary.gameweekPoints}
              live={live}
              className="font-mono text-[36px] font-black leading-none tracking-tight text-text-primary"
            />
            {hit && (
              <span className={`font-mono text-[12px] font-bold ${DOWN}`}>
                −{summary.transfersCost} hit
              </span>
            )}
            {/* PENDING BONUS IS NOT ADDED IN. `gameweekPoints` is FPL's own
                number and has to keep matching the FPL app; folding a
                projection into it would put the two out of step with no
                visible cause. Shown beside it, in the accent, with the word,
                as the thing still to come. */}
            {pending > 0 && (
              <span className="font-mono text-[12px] font-bold text-orange-700 dark:text-orange-400">
                +{pending} bonus
              </span>
            )}
          </div>
          {vsAverage !== null && (
            <p className="mt-1.5 text-[13px] text-text-primary/60">
              <span
                className={`font-mono font-bold tabular-nums ${
                  vsAverage > 0 ? UP : vsAverage < 0 ? DOWN : FLAT
                }`}
              >
                {/* `±` for dead level, which keeps a zero from reading as a
                    missing value. */}
                {vsAverage > 0 ? "+" : vsAverage < 0 ? "−" : "±"}
                {Math.abs(vsAverage)}
              </span>{" "}
              vs average{" "}
              <span className="font-mono tabular-nums">({average})</span>
            </p>
          )}
        </div>

        <div className="hide-scrollbar flex gap-6 overflow-x-auto lg:grid lg:flex-1 lg:grid-cols-4 lg:gap-x-6 lg:overflow-visible lg:pb-[1px]">
          <Stat label="Total" value={summary.totalPoints.toLocaleString("en-GB")} />
          <Stat label="Overall rank">
            {rank(summary.overallRank)}
            <RankMove
              current={summary.overallRank}
              previous={summary.previousOverallRank}
            />
          </Stat>
          <Stat label="GW rank" value={rank(summary.gameweekRank)} />
          <Stat
            label="Team value"
            title={`Squad cost ${money(summary.squadCost)} + bank ${money(
              summary.bank,
            )} = team value ${money(summary.teamValue)}`}
          >
            {money(summary.teamValue)}
            <ValueDelta delta={summary.valueDelta} />
          </Stat>
        </div>

        {/* The deadline, pushed to the far right where the eye ends the row.
            Desktop only: below `lg` the deadline strip under this bar has it. */}
        {deadline && (
          <div className="hidden shrink-0 lg:block lg:self-center">{deadline}</div>
        )}
      </div>
    </section>
  );
}
