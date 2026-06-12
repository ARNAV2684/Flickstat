import Image from "next/image";
import Link from "next/link";
import { InfiniteSlider } from "@/components/motion-primitives/infinite-slider";
import { wcGroupHref } from "@/lib/constants/wc";
import wcGroups from "@/lib/constants/wc-groups.json";
import wcColors from "@/color";

// Static brand-colour gradient for the ticker bar, built from the United 2026
// bid palette in color.js: torch-red → neutral-green → hermes-blue, wrapping
// back toward red. Rendered as a SUBTLE low-opacity wash (~13%) over the same
// warm base as the header (#1A1819) — matching the house language of colour
// as quiet gradient washes, not saturated bands.
const RED = wcColors["world-cup-torch-red"];
const GREEN = wcColors["world-cup-neutral-green"];
const BLUE = wcColors["world-cup-hermes"];
const WC_TICKER_GRADIENT = `linear-gradient(90deg, ${RED}24 0%, ${GREEN}1f 38%, ${BLUE}26 72%, ${RED}24 100%)`;

/**
 * Site-wide World Cup groups ticker — a full-width marquee pinned above the
 * header that scrolls all 12 groups (label + the four nation badges). Static
 * data, imported straight from wc-groups.json (no DB hit); the only client
 * code is the InfiniteSlider animation underneath.
 *
 * Each group cell links through to its detail page (/worldcup/group/[id]).
 * Sits on the same warm base as the header with a matching blur + border so
 * it reads as one chrome stack; left/right fade masks let cells melt at the
 * edges. Header offsets itself by --spacing-wc-ticker to sit just below.
 */

type TickerTeam = {
  country_name: string;
  badge_url: string | null;
};

function GroupCell({
  label,
  teams,
}: {
  label: string;
  teams: TickerTeam[];
}) {
  return (
    <Link
      href={wcGroupHref(label)}
      className="group flex items-center gap-2.5 rounded-md px-3 transition-colors hover:bg-white/[0.04]"
      aria-label={`Group ${label}`}
    >
      <span className="font-mono text-[12px] font-semibold uppercase tracking-wide text-white/55 transition-colors group-hover:text-white/80">
        Group {label}
      </span>
      <span className="flex items-center gap-1.5">
        {teams.map((t) =>
          t.badge_url ? (
            <Image
              key={t.country_name}
              src={t.badge_url}
              alt={t.country_name}
              title={t.country_name}
              width={20}
              height={20}
              className="h-5 w-5 shrink-0 object-contain"
            />
          ) : (
            <span
              key={t.country_name}
              title={t.country_name}
              className="h-5 w-5 shrink-0 rounded-full bg-white/10"
            />
          ),
        )}
      </span>
    </Link>
  );
}

export function WcGroupsTicker() {
  return (
    <div className="sticky top-0 z-[60] h-[var(--spacing-wc-ticker)] overflow-hidden border-b border-bg-elevated bg-[#1A1819]">
      {/* Subtle WC brand-colour wash over the warm base (no dark overlay
          needed — the base is already dark, labels stay legible). */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{ background: WC_TICKER_GRADIENT }}
      />

      {/* FIFA World Cup 2026 emblem pinned to the left, height = the bar */}
      <div className="absolute left-0 top-0 bottom-0 z-20 flex items-center pl-2.5 pointer-events-none">
        <img
          src="/2026_FIFA_World_Cup.svg"
          alt="FIFA World Cup 2026"
          className="h-full w-auto py-1.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]"
        />
      </div>

      <div
        className="relative z-10 flex h-full items-center pl-12"
        style={{
          maskImage:
            "linear-gradient(to right, transparent, black 8%, black 96%, transparent)",
          WebkitMaskImage:
            "linear-gradient(to right, transparent, black 8%, black 96%, transparent)",
        }}
      >
        <InfiniteSlider gap={28} speed={32} speedOnHover={10} className="w-full">
          {wcGroups.groups.map((g) => (
            <GroupCell
              key={g.group_label}
              label={g.group_label}
              teams={g.teams}
            />
          ))}
        </InfiniteSlider>
      </div>
    </div>
  );
}
