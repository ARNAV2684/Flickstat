/**
 * Original written recap for a finished match. Null until manually written
 * for that match (see project process notes) — renders nothing so the card
 * (and any ad unit placed near it) never shows against a blank match.
 */
export function WcMatchRecap({ recap }: { recap: string | null }) {
  if (!recap) return null;

  return (
    <section>
      <h2 className="mb-3 font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25">
        Match recap
      </h2>
      <div className="rounded-xl border border-text-primary/[0.08] bg-text-primary/[0.02] p-4 md:p-5">
        <p className="text-[13px] leading-relaxed text-text-primary/75 md:text-sm">
          {recap}
        </p>
      </div>
    </section>
  );
}
