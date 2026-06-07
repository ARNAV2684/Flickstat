import { Fragment } from "react";
import { WC_HOST_NATIONS, WC_THEME } from "@/lib/constants/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { WcCountdown } from "./wc-countdown";

/**
 * Tournament hero — the centerpiece of the WC homepage. Mono kicker
 * (hosts) → big title with a gold "2026" accent (the way "flickstat"
 * carries coral) → live countdown to first kick-off. Sits on the shell's
 * blue+gold glow. Post-kickoff the countdown swaps for Matchday Heroes.
 */
export function WcHero() {
  return (
    <header className="mb-10 md:mb-16 text-center">
      {/* <p className="font-mono text-[12px] md:text-[13px] uppercase tracking-[3px]">
        {WC_HOST_NATIONS.map((host, i) => (
          <Fragment key={host.name}>
            {i > 0 && <span className="text-white/25">{"  ·  "}</span>}
            <span style={{ color: lightenIfVisible(host.colour) }}>
              {host.name}
            </span>
          </Fragment>
        ))}
      </p> */}

      <h1 className="mt-3 text-4xl md:text-6xl font-black tracking-tight leading-[1.05]">
        <span className="text-white">World Cup</span>{" "}
        <span style={{ color: WC_THEME.gold }}>2026</span>
      </h1>

      <p className="mt-3 mb-7 md:mb-9 text-[14px] md:text-[15px] text-white/45">
        48 nations · 12 groups · the road to MetLife begins June 11
      </p>

      <WcCountdown />
    </header>
  );
}
