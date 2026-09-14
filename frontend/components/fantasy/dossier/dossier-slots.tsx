import type { FplPlayerDossier } from "@/lib/queries/fpl-team";
import { defaultMetricCell, type DossierSection } from "./metrics";

/**
 * The position block: the specialist read, as a grid of slot cards.
 *
 * WHY THIS IS NOT `FplDossierSection`. The spine and this block are the same
 * data shape and deliberately not the same drawing. A spine column is four or
 * five label/value rows sharing one heading, which a `<dl>` of rows expresses
 * exactly. A position block is nine to fourteen figures with no ordering a
 * reader can rely on — a defender's list runs clean sheets, xGC, defensive
 * actions, goals, corner order — and fourteen rows in a single column is the
 * exact shape that made the old panel need collapsing. Cards wrap into two and
 * three columns, so the block gets about a third of the height and each figure
 * keeps a label sitting directly above it rather than a tracking-width away
 * across a dotted leader.
 *
 * IT KEEPS ITS BLURB VISIBLE, and it is the only block that does. One sentence
 * on why this set decides anything FOR THIS POSITION is what stops a reader
 * applying a midfielder's instincts to a goalkeeper's numbers — "saves and
 * clean sheets pull against each other" is not deducible from the rows under
 * it. The spine's four blurbs are generic by comparison and moved to `title`
 * (see `dossier-section.tsx`); this one has the panel's full width and earns
 * the two lines.
 *
 * STILL A `<dl>`. A card is a visual grouping, not a semantic one — each card
 * is a term and its definition, and wrapping the pair in a styled `div` inside
 * the list keeps that true while the grid does the layout.
 */
export function FplDossierSlots({
  section,
  dossier,
  position,
}: {
  section: DossierSection;
  dossier: FplPlayerDossier;
  /** Shown in the count line — "9 fields · FWD". */
  position: string;
}) {
  return (
    <section
      aria-label={section.label}
      className="border-t border-text-primary/[0.06] px-4 pb-4 pt-3"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
          {section.label}
        </h3>
        <span
          aria-hidden="true"
          className="shrink-0 font-mono text-[11px] uppercase tracking-[1px] tabular-nums text-text-primary/20"
        >
          {section.metrics.length} fields · {position}
        </span>
      </div>

      {section.blurb && (
        <p className="mt-1.5 text-[12.5px] leading-snug text-text-primary/40">
          {section.blurb}
        </p>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-1.5 @[420px]:grid-cols-3 @[680px]:grid-cols-4 @[1040px]:grid-cols-6">
        {section.metrics.map((metric) => (
          <div
            key={metric.key}
            title={metric.title}
            className="min-w-0 rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.02] px-2.5 py-2"
          >
            <dt className="truncate font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-text-primary/35">
              {metric.label}
            </dt>
            <dd className="m-0 mt-1 font-mono text-[15px] font-semibold tabular-nums text-text-primary/85">
              {metric.render
                ? metric.render(dossier)
                : defaultMetricCell(metric, dossier)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
