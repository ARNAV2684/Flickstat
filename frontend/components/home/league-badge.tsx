"use client";

/**
 * Which league a hub section is showing, where its league filter used to be.
 *
 * NOT A CONTROL. There is one league switcher for the page now; seven buttons
 * that all did the same thing were the problem it replaced. This only says
 * what the section beneath it is about, so a reader halfway down the page
 * never has to scroll back up to find out.
 *
 * It also restores something the filters did by accident: they sat inside
 * each <Shareable> node, so an exported PNG showed which league it was
 * captured from. Without them an exported table would be anonymous. The badge
 * sits in the same place, so exports carry it.
 *
 * It labels the DATA, so it reads `routeLeague`, not the optimistic `league`.
 * During the moment between clicking another league and that route
 * committing, the section still holds the old league's numbers (dimmed by
 * HubPendingVeil); a badge naming the new league over them would be false.
 *
 * Crest is rendered from lib/constants/leagues.ts artwork rather than a
 * text code -- "LAL" was the only place the hub still identified a league by
 * an abbreviation, and a badge is recognised without being learned.
 */

import { useHubScope } from "@/lib/home/hub-route";
import { cn } from "@/lib/utils";

const CREST_W = 16;

export function LeagueBadge({ className }: { className?: string }) {
  const { routeLeague, meta } = useHubScope();
  const l = meta(routeLeague);
  // Outside a hub page there is no registry, and no league to name.
  if (!l) return null;

  const crestH = Math.round((l.logoHeight * CREST_W) / 26);

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap",
        "font-mono text-[11px] uppercase tracking-[1.5px] text-text-primary/40",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local SVG crest */}
      <img
        src={l.logo}
        alt=""
        width={CREST_W}
        height={crestH}
        className="shrink-0 object-contain"
        style={{ width: CREST_W, height: crestH }}
      />
      {l.name}
    </span>
  );
}
