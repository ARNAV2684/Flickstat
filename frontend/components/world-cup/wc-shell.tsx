/**
 * World Cup area wrapper. Deliberately uses NO background colour — it sits
 * on the same warm near-black base (#1A1819) as the header and footer, so
 * there's no seam (the earlier cool-blue box is gone). The WC "spark" is a
 * single subtle FIFA-blue + gold radial glow at the very top that melts up
 * into the header and down into the base, plus gold accents and nation
 * colours in the content below — the EPL approach: richness from accents,
 * not a different canvas.
 */

/** Top-of-page glow: blue dome with a warm gold core, fading to nothing. */
const HERO_GLOW =
  "radial-gradient(ellipse 75% 55% at 50% -12%, rgba(11,95,255,0.16), transparent 60%)," +
  "radial-gradient(ellipse 45% 35% at 50% -8%, rgba(245,197,24,0.09), transparent 55%)";

export function WcShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[460px]"
        style={{ background: HERO_GLOW }}
      />
      <div className="relative max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-10">
        {children}
      </div>
    </div>
  );
}
