/**
 * World Cup area wrapper. Deliberately uses NO background colour — it sits
 * on the same warm near-black base (#1A1819) as the header and footer, so
 * there's no seam (the earlier cool-blue box is gone). The WC "spark" is a
 * single subtle FIFA-blue + gold radial glow at the very top that melts up
 * into the header and down into the base, plus gold accents and nation
 * colours in the content below — the EPL approach: richness from accents,
 * not a different canvas.
 */

export function WcShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden">
      {/* Top-of-page glow: blue dome with a warm gold core, fading to
          nothing. Lower alpha in light mode — the same values read as a
          moody dark-blue depth cue on the dark bg, but muddy toward pink
          on a light one, see --wc-hero-glow in globals.css. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[460px]"
        style={{ background: "var(--wc-hero-glow)" }}
      />
      <div className="relative max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-10">
        {children}
      </div>
    </div>
  );
}
