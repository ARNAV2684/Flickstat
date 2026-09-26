import { StatRow } from "@/components/fantasy/cells";
import {
  defaultMetricCell,
  type DossierSection,
  type FplMetricSource,
} from "@/components/fantasy/dossier/metrics";

/**
 * One section of the metric registry, drawn for this page's width.
 *
 * WHY THIS IS NOT `dossier-section.tsx`. The registry is shared — this file
 * imports the same `DossierSection` objects the dossier renders, so a metric
 * added there appears here — but the LAYOUT is not. That component is built for
 * a ~250px column beside a pitch, which is why it hides its blurb in a `title`
 * and prints a row count so a reader can decide whether to look. This panel has
 * the full content width of a player page, so the blurb is visible prose (it is
 * the sentence that changes how the numbers under it should be read) and the
 * rows flow into columns instead of stacking twenty deep.
 *
 * Reusing the registry and not the renderer is the whole point of
 * `FplMetricSource`: two surfaces, one definition of what a midfielder's numbers
 * are, and no second list to drift.
 *
 *
 * A `<dl>`, VIA `StatRow`'s `semantic` FLAG. Every row is a term and its
 * definition — "Def. / 90" and "3.1" — which is what a description list means,
 * and a screen reader announces the pair as one thing instead of two loose
 * strings. Same component, same classes as the dossier, so the two surfaces
 * still read as one product.
 */
export function FplMetricBlock({
  section,
  source,
  /** Column count at `sm` and up. The position block has more rows than any
   *  spine section and earns three; the spine sits at two. */
  columns = 2,
}: {
  section: DossierSection;
  source: FplMetricSource;
  columns?: 2 | 3;
}) {
  return (
    <section aria-label={section.label} className="min-w-0">
      <h4 className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/70">
        {section.label}
      </h4>
      {section.blurb && (
        <p className="mt-1 max-w-prose text-[12px] leading-relaxed text-text-primary/45">
          {section.blurb}
        </p>
      )}
      <dl
        className={`mt-1 grid grid-cols-1 gap-x-6 ${
          columns === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"
        }`}
      >
        {section.metrics.map((metric) => (
          <div
            key={metric.key}
            className="border-b border-text-primary/5 last:border-b-0"
          >
            <StatRow label={metric.label} title={metric.title} semantic>
              {metric.render
                ? metric.render(source)
                : defaultMetricCell(metric, source)}
            </StatRow>
          </div>
        ))}
      </dl>
    </section>
  );
}
