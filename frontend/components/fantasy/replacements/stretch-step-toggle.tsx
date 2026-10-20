import Link from "next/link";
import {
  STRETCH_STEPS,
  fplTeamHref,
  type FplTeamParams,
  type StretchStep,
} from "@/lib/utils/fpl-replacements";

/**
 * How far past the budget the second band reaches: +0.1, +0.2 or +0.5.
 *
 * A LADDER RATHER THAN A CONSTANT, because the three rungs answer different
 * questions. +0.1 is "one downgrade away". +0.2 is the default and, not by
 * coincidence, the width of the gap a selling-price estimate can be wrong by.
 * +0.5 is "what could I reach if I restructured over the next couple of
 * gameweeks" — a planning question rather than a this-week one.
 *
 * A SEGMENTED CONTROL, NOT THREE BUTTONS. The options are exclusive and
 * exhaustive, which is what a segmented control says and what a row of
 * separate buttons does not: three detached pills read as three independent
 * toggles you might turn on together.
 *
 * LINKS, NOT STATE, on the same argument as the gameweek switcher — and NOT on
 * the argument that applies to the selection. "How far past budget to reach" is
 * the same question whoever is asking, so it belongs in a URL: shareable,
 * survives the back button, and keeps this a server component. WHICH player you
 * are replacing is per-person, which is why that one is client state and this
 * one is not. `fplTeamHref` carries `gw` through, which is the entire reason
 * that helper exists.
 */

const CELL =
  "flex-1 px-3 py-1.5 text-center font-mono text-[12px] font-bold tracking-[0.06em] transition-colors duration-150 motion-reduce:transition-none";

export function FplStretchStepToggle({
  params,
  active,
}: {
  params: FplTeamParams;
  active: StretchStep;
}) {
  return (
    <div className="flex items-center gap-3">
      <span
        id="stretch-step-label"
        className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-text-primary/35"
      >
        Reach
      </span>
      <div
        // A group rather than a radiogroup: these are links that navigate, and
        // announcing them as radio inputs would promise form semantics the
        // markup does not have.
        role="group"
        aria-labelledby="stretch-step-label"
        className="flex overflow-hidden rounded-[10px] border border-text-primary/10 divide-x divide-text-primary/10"
      >
        {STRETCH_STEPS.map((step) => {
          const isActive = step === active;
          return (
            <Link
              key={step}
              href={fplTeamHref(params, { st: step })}
              scroll={false}
              // `aria-current` because one of these IS the page you are on.
              aria-current={isActive ? "true" : undefined}
              title={`Show players up to £${step.toFixed(1)}m above your budget`}
              className={`${CELL} cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-500 ${
                isActive
                  ? "bg-orange-500 text-[#1A1819]"
                  : "text-text-primary/55 hover:bg-text-primary/[0.05] hover:text-text-primary"
              }`}
            >
              +{step.toFixed(1)}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
