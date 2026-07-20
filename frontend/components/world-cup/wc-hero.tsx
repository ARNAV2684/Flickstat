import Image from "next/image";
import { WC_THEME } from "@/lib/constants/wc";
import { WcHeroTicker } from "./wc-hero-ticker";
import type { WcChampion } from "@/lib/queries/wc/landing";

/**
 * Tournament hero — the centerpiece of the WC homepage. Now permanently the
 * champions banner: Spain's badge, the "world champions" headline, and a
 * curated Spain-only ticker (see wc-hero-ticker.tsx) replacing the old
 * tournament-wide "Did you know?" facts now that there's nothing left to
 * play for.
 */
interface WcHeroProps {
  champion: WcChampion | null;
}

export function WcHero({ champion }: WcHeroProps) {
  return (
    <header className="mb-10 md:mb-14 text-center">
      <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-[1.05]">
        {champion?.badgeUrl ? (
          <Image
            src={champion.badgeUrl}
            alt={`${champion.countryName} badge`}
            width={48}
            height={48}
            className="inline-block h-9 w-9 md:h-11 md:w-11 align-middle object-contain"
          />
        ) : (
          <span className="align-middle" role="img" aria-label="Spain flag">
            🇪🇸
          </span>
        )}{" "}
        <span className="text-text-primary">Spain are the</span>{" "}
        <span style={{ color: WC_THEME.gold }}>world champions</span>
      </h1>

      <WcHeroTicker colourPrimary={champion?.colourPrimary ?? null} />
    </header>
  );
}
