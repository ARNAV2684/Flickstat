import { WC_THEME } from "@/lib/constants/wc";
import { WcCountdown } from "./wc-countdown";

/**
 * Tournament hero — the centerpiece of the WC homepage. Mono kicker
 * (hosts) → big title with a gold "2026" accent (the way "flickstat"
 * carries coral) → live countdown to the next kick-off. Sits on the shell's
 * blue+gold glow. `nextKickoff` (the soonest upcoming fixture) keeps the
 * countdown ticking through the tournament; it falls back to the opener.
 */
export function WcHero({ nextKickoff }: { nextKickoff?: string | null }) {
  return (
    <header className="mb-10 md:mb-16 text-center">
      <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-[1.05]">
        <span className="text-white">World Cup</span>{" "}
        <span style={{ color: WC_THEME.gold }}>2026</span>
      </h1>

      <p className="mt-3 mb-7 md:mb-9 text-[14px] md:text-[15px] text-white/45">
        48 nations · 12 groups · the road to MetLife begins June 11
      </p>

      {nextKickoff && (
        <p className="mb-3 font-mono text-[10px] uppercase tracking-[3px] text-white/30">
          Next kick-off
        </p>
      )}
      <WcCountdown target={nextKickoff} />
    </header>
  );
}
