/**
 * Reusable "coming once the tournament starts" placeholder panel — used for
 * nation-page tabs whose data only exists post-kickoff (lineups, analytics,
 * highlights). Keeps the structure visible now and fills in automatically once
 * the data lands.
 */
export function WcComingSoon({
  title,
  description,
  footer,
}: {
  title: string;
  description: string;
  footer: string;
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-text-primary/[0.1] bg-text-primary/[0.012] px-6 py-10 text-center">
      <p className="text-[16px] font-semibold text-text-primary/75">{title}</p>
      <p className="mt-2 text-[13px] leading-relaxed text-text-primary/40 max-w-md mx-auto">
        {description}
      </p>
      <p className="mt-4 font-mono text-[11px] uppercase tracking-[1.5px] text-text-primary/30">
        {footer}
      </p>
    </div>
  );
}
