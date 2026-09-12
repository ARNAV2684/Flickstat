import type { FplPlayerDossier } from "@/lib/queries/fpl-team";
import { StatRow } from "../cells";
import { defaultMetricCell, type DossierSection } from "./metrics";

/**
 * One block of the dossier: a heading, an optional sentence, and its rows.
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
 * COLLAPSIBLE FROM THE THIRD SECTION ON. The panel is five or six sections and
 * twenty-five-odd rows, which is a long way to scroll past for someone who has
 * already made up their mind. Availability and Returns stay open — they are
 * the two that decide most transfers outright — and the rest are `<details>`.
 *
 * `open` IS UNCONDITIONAL, NOT RESPONSIVE, and that is a deliberate
 * simplification of what the plan asked for ("open by default on `lg`"). The
 * `open` attribute is markup, so a breakpoint-dependent default needs a media
 * query in JavaScript, a re-render after mount, and a decision about what
 * happens when someone resizes after collapsing one by hand. All of it to
 * pre-collapse sections on a viewport where this route is explicitly untuned
 * (see the docblock on app/fantasy/team/layout.tsx). Everything is open, and
 * anyone who wants less can close it.
 */
export function FplDossierSection({
  section,
  dossier,
  collapsible,
}: {
  section: DossierSection;
  dossier: FplPlayerDossier;
  /** `<details>` rather than a plain block. Set for the third onwards. */
  collapsible: boolean;
}) {
  const heading = (
    <h3 className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
      {section.label}
    </h3>
  );

  const body = (
    <>
      {section.blurb && (
        <p className="mt-1 text-[12.5px] leading-snug text-text-primary/40">
          {section.blurb}
        </p>
      )}
      <dl className="mt-1 divide-y divide-text-primary/[0.05]">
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
    </>
  );

  if (!collapsible) {
    return (
      <section aria-label={section.label} className="px-4 py-3">
        {heading}
        {body}
      </section>
    );
  }

  return (
    <details open className="group px-4 py-3">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        {heading}
        {/* A rotating chevron rather than the words "Show"/"Hide": the state
            is already legible from whether the rows are there, and this row
            is a heading rather than a control with a label. */}
        <span
          aria-hidden="true"
          className="font-mono text-[10px] text-text-primary/30 transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none"
        >
          ▸
        </span>
      </summary>
      {body}
    </details>
  );
}
