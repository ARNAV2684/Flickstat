import Image from "next/image";
import Link from "next/link";
import { WC_THEME, wcMatchHref } from "@/lib/constants/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { WinBadge } from "@/components/world-cup/win-badge";
import {
  formatKnockoutDate,
  shortenSeed,
  type ZoomConfig,
} from "@/lib/wc/bracket/layout";
import type { KnockoutMatch, TeamSlot } from "@/lib/wc/bracket/types";

/**
 * One knockout match node — two stacked rows (home/away) on a glass card,
 * the whole node linking to /worldcup/match/{id}. Label density follows the
 * zoom level: full team/seed name (L1) → short seed (L2) → 3-letter code (L3).
 * The badge slot is always reserved so resolved and unresolved rows align.
 * The Final gets the gold-emphasis treatment.
 */

function nodeText(slot: TeamSlot, density: ZoomConfig["knockoutLabel"]): string {
  if (slot.resolved) {
    if (density === "code") return slot.teamCode ?? slot.teamName ?? "TBD";
    return slot.teamName ?? "TBD";
  }
  return shortenSeed(slot.seedLabel ?? "TBD", density);
}

function Side({
  slot,
  cfg,
  dim,
}: {
  slot: TeamSlot;
  cfg: ZoomConfig;
  dim?: boolean;
}) {
  const accent = slot.colourPrimary
    ? lightenIfVisible(slot.colourPrimary)
    : WC_THEME.neutralAccent;
  const text = nodeText(slot, cfg.knockoutLabel);
  // Show the badge at every density — a 14px badge still fits the code-level
  // node, and dropping it left the whole bracket logo-less at the desktop
  // default zoom (L3).
  const showBadge = true;

  return (
    <div
      className="flex h-1/2 items-center gap-1.5 px-2"
      style={{ borderLeft: `2px solid ${slot.resolved ? accent : "transparent"}` }}
    >
      {showBadge ? (
        slot.resolved && slot.badgeUrl ? (
          <Image
            src={slot.badgeUrl}
            alt=""
            width={cfg.badgePx}
            height={cfg.badgePx}
            className="shrink-0 object-contain"
          />
        ) : (
          <span
            className="shrink-0 rounded-full bg-text-primary/[0.07]"
            style={{ width: cfg.badgePx, height: cfg.badgePx }}
          />
        )
      ) : null}
      <span
        className={`min-w-0 flex-1 truncate ${
          slot.resolved ? "font-semibold text-text-primary/90" : "font-medium text-text-primary/45"
        }`}
        style={{ fontSize: cfg.fontPx }}
      >
        {text}
      </span>
      {slot.won && <WinBadge />}
    </div>
  );
}

export function MatchNode({
  match,
  cfg,
  emphasis,
}: {
  match: KnockoutMatch;
  cfg: ZoomConfig;
  emphasis?: boolean;
}) {
  const date = cfg.showDates ? formatKnockoutDate(match.kickoffISO) : null;

  return (
    <div className="relative" style={{ height: cfg.nodeHeight }}>
      {date && (
        <span className="absolute -top-[14px] left-0 truncate font-mono text-[10px] text-text-primary/30">
          {date}
        </span>
      )}
      <Link
        href={wcMatchHref(match.matchId)}
        className="block h-full overflow-hidden rounded-[9px] border transition hover:brightness-125"
        style={
          emphasis
            ? {
                borderColor: `${WC_THEME.gold}55`,
                background: `linear-gradient(135deg, ${WC_THEME.gold}14, rgba(var(--fs-ink-rgb),0.02) 60%)`,
              }
            : {
                borderColor: "rgba(var(--fs-ink-rgb),0.06)",
                background: "rgba(var(--fs-ink-rgb),0.02)",
              }
        }
      >
        <Side slot={match.home} cfg={cfg} />
        <div className="h-px bg-text-primary/[0.06]" />
        <Side slot={match.away} cfg={cfg} />
      </Link>
    </div>
  );
}
