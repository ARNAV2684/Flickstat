import type { FplPlayerDossier } from "@/lib/queries/fpl-team";
import { StatRow } from "../cells";
import { defaultMetricCell, type DossierSection } from "./metrics";

/**
 * One column of the spine: a heading, a count, and its rows.
 *
 * IT READS THE REGISTRY AND NOTHING ELSE. There is no `switch` on a section
 * key and no special case for the fixture run or the trend charts — those
 * declare their own `render` in `metrics.tsx`. That is the rule the column
 * registry next door has held to across four migrations, and it is the only
 * thing keeping this file from growing into the panel.
 *
 * A `<dl>`, VIA `StatRow`'s `semantic` FLAG. Every row here is a term and its
 * definition — "Saves per 90" and "3.41" — which is what a description list
 * means, and a screen reader announces the pair as one thing instead of two
 * loose strings. The gameweek panel below uses the same component WITHOUT the
 * flag because it is a set of unrelated figures rather than pairs; the classes
 * are identical either way, which is what makes the two panels look like one
 * surface.
 *
 *
 * IT USED TO BE A COLLAPSIBLE FULL-WIDTH BLOCK. It is now a grid cell, and the
 * `<details>` is gone. Five stacked sections of four-to-five rows was
 * twenty-five rows in a single column — long enough that collapsing the last
 * three was the only way to keep the replacements button reachable, which in
 * turn meant the reader had to open a section to find out whether it held
 * anything they wanted. Two columns halve the height outright, and a panel
 * that fits does not need to be foldable. Anyone hunting one number now scans
 * rather than expands.
 *
 * THE BLURB MOVED INTO `title`, AND THAT IS THE ONE REAL LOSS HERE. A cell
 * about 250px wide cannot carry two lines of prose above four rows without
 * undoing the height the grid just bought. The position block keeps ITS blurb
 * visible (see `dossier-slots.tsx`) because there is exactly one of them, it
 * has the width of the panel, and it is the sentence that actually changes how
 * the numbers under it should be read. If a spine blurb ever becomes
 * load-bearing enough to need showing on touch, it belongs there instead.
 */
export function FplDossierSection({
  section,
  dossier,
}: {
  section: DossierSection;
  dossier: FplPlayerDossier;
}) {
  return (
    <section
      aria-label={section.label}
      className="min-w-0 border-t border-text-primary/[0.06] px-4 pb-1 pt-3"
    >
      <div className="flex items-baseline justify-between gap-2">
        {/* `title` on the heading rather than the section, so the tooltip is
            reachable by pointing at the words it explains rather than at any
            of the ~180px of empty cell beside them. */}
        <h3
          title={section.blurb}
          className="font-mono text-[14px] font-bold uppercase tracking-[1.5px] text-text-primary"
        >
          {section.label}
        </h3>
        {/* The row count. Cheap, and it tells a reader scanning for something
            whether this cell is worth their eyes before they read any of it. */}
        {/* <span
          aria-hidden="true"
          className="font-mono text-[11px] tabular-nums text-text-primary/20"
        >
          {section.metrics.length}
        </span> */}
      </div>

      <dl className="mt-0.5 divide-y divide-text-primary/[0.05]">
        {section.metrics.map((metric) => (
          <StatRow
            key={metric.key}
            label={metric.label}
            title={metric.title}
            semantic
          >
            {metric.render
              ? metric.render(dossier)
              : defaultMetricCell(metric, dossier)}
          </StatRow>
        ))}
      </dl>
    </section>
  );
}
