import { WC_THEME } from "@/lib/constants/wc";
import { WcHeroTicker } from "./wc-hero-ticker";
import type { WcHeroTickerData } from "@/lib/queries/wc/hero-ticker";

/**
 * Tournament hero — the centerpiece of the WC homepage. Mono kicker (hosts) →
 * big title with a gold "2026" accent (the way "flickstat" carries coral). Sits
 * on the shell's blue+gold glow. The top-performer stat cards lead directly
 * below it.
 */
interface WcHeroProps {
  ticker: WcHeroTickerData | null;
}

export function WcHero({ ticker }: WcHeroProps) {
  return (
    <header className="mb-10 md:mb-14 text-center">
      <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-[1.05]">
        <span className="text-text-primary">World Cup</span>{" "}
        <span style={{ color: WC_THEME.gold }}>2026</span>
      </h1>

      {ticker ? (
        <WcHeroTicker data={ticker} />
      ) : (
        <p className="mt-3 text-[14px] md:text-[15px] text-text-primary/45">
          48 nations · 12 groups · the road to MetLife
        </p>
      )}
    </header>
  );
}
