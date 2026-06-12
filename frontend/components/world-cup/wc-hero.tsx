import { WC_THEME } from "@/lib/constants/wc";

/**
 * Tournament hero — the centerpiece of the WC homepage. Mono kicker (hosts) →
 * big title with a gold "2026" accent (the way "flickstat" carries coral). Sits
 * on the shell's blue+gold glow. The top-performer stat cards lead directly
 * below it.
 */
export function WcHero() {
  return (
    <header className="mb-10 md:mb-14 text-center">
      <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-[1.05]">
        <span className="text-white">World Cup</span>{" "}
        <span style={{ color: WC_THEME.gold }}>2026</span>
      </h1>

      <p className="mt-3 text-[14px] md:text-[15px] text-white/45">
        48 nations · 12 groups · the road to MetLife
      </p>
    </header>
  );
}
