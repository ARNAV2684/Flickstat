"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { StandingsRow, FormTableRow } from "@/types/team";
import { LeagueFilter, ScopeNote } from "@/components/ui/league-filter";
import { useLeagueScope } from "@/lib/home/league-scope";
import { dummyLeague } from "@/lib/home/dummy-leagues";

/**
 * Table — league standings at a glance, now carrying the last-5 form guide
 * that used to sit in its own card alongside. Shows the top 6 by default with
 * a "Show All" toggle to expand to all 20 teams. Played / Won / GD / Form /
 * Points, with team colour accents and a leader glow.
 *
 * Comparative within a closed set (one league's teams, ranked against each
 * other), so it carries a league filter. `standings` is the live Premier
 * League table; the other four leagues render placeholder tables until their
 * ingest lands.
 *
 * Layout: the team column is `position: sticky` inside a horizontal scroller,
 * so on a phone the crest and name stay pinned while P/W/GD/Form/Pts scroll
 * underneath. From md up the row fits, the team cell flexes to fill the width,
 * and sticky never engages because there is no overflow to scroll.
 */

const INITIAL = 6;

const FORM_DOT: Record<string, { bg: string; label: string }> = {
  W: { bg: "rgba(74,222,128,0.85)", label: "Win" },
  D: { bg: "rgba(160,160,170,0.5)", label: "Draw" },
  L: { bg: "rgba(248,113,113,0.7)", label: "Loss" },
};

/* Column widths live in one place so the header and body rows cannot drift
   apart. Full static class strings — Tailwind only scans for those. */
const COL = {
  team: "sticky left-0 z-10 shrink-0 min-w-0 w-[168px] md:w-auto md:flex-1 pl-4 pr-3",
  p: "shrink-0 w-9 text-center",
  w: "shrink-0 w-9 text-center",
  gd: "shrink-0 w-11 text-center",
  form: "shrink-0 w-[124px] text-center",
  pts: "shrink-0 w-14 pr-4 text-right",
};

const LABEL = "font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20";

/* The pinned cell has to be opaque or the scrolling columns show through it.
   `bg-bg-primary` is the page colour token, so this follows the light/dark
   theme instead of hardcoding a hex. Dropped at md, where nothing sticks. */
const STICKY_BG = "bg-bg-primary md:bg-transparent";

interface Props {
  standings: StandingsRow[];
  /** Last-5 form, joined to standings on `lens_team_id`. Optional: a league
   *  whose form query came back empty still renders the table, just with a
   *  blank Form column. */
  formTable?: FormTableRow[];
}

export function TitleRace({ standings, formTable = [] }: Props) {
  const [expanded, setExpanded] = useState(false);
  const { league, setLeague } = useLeagueScope();

  const sample = dummyLeague(league);
  const rows = sample?.standings ?? standings;
  const form = sample?.formTable ?? formTable;

  // Form comes back as its own ranking (sorted by recent points), so pairing
  // by index would staple the wrong run onto the wrong club — join on team id.
  const formById = new Map(form.map((f) => [f.lens_team_id, f]));

  if (rows.length === 0) return null;

  const visible = expanded ? rows : rows.slice(0, INITIAL);
  const hasMore = rows.length > INITIAL;

  return (
    <div>
      {/* Header — title + league filter. Wraps to two lines on narrow phones
          rather than squeezing the filter rail. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-3">
        <div className="flex items-baseline gap-2 min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25">
            Table
          </p>
          <ScopeNote league={league} />
        </div>
        <LeagueFilter
          variant="compact"
          value={league}
          onChange={(id) => {
            setLeague(id);
            setExpanded(false);
          }}
          label="Filter the table by league"
        />
      </div>

      {/* Placeholder rows have no team page behind them — keep them inert. */}
      <div
        className={`rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden ${
          sample ? "[&_a]:pointer-events-none" : ""
        }`}
      >
        {/* Horizontal scroller. Everything that has to stay column-aligned
            lives inside it; the Show All button deliberately does not, so it
            stays put while the stats scroll. */}
        <div className="overflow-x-auto">
          {/* Header */}
          <div className="flex items-center py-2.5 border-b border-text-primary/[0.05]">
            <div
              className={`${COL.team} ${STICKY_BG} flex items-center gap-2.5`}
              /* Transparent bar matches the colour bar on body rows, so the
                 header label lines up with the team names below it. */
              style={{ borderLeft: "3px solid transparent" }}
            >
              <span className={`w-5 shrink-0 text-center ${LABEL}`}>#</span>
              <span className={LABEL}>Team</span>
            </div>
            <span className={`${COL.p} ${LABEL}`}>P</span>
            <span className={`${COL.w} ${LABEL}`}>W</span>
            <span className={`${COL.gd} ${LABEL}`}>GD</span>
            <span className={`${COL.form} ${LABEL}`}>Form</span>
            <span className={`${COL.pts} ${LABEL}`}>Pts</span>
          </div>

          {visible.map((row) => {
            const colour = row.colour_primary ?? "#555";
            const isLeader = row.position === 1;
            const slug = row.normalized_name.replace(/ /g, "-");
            // The form query returns the last 5 newest-first. Reverse so the
            // row reads chronologically left to right (oldest to newest),
            // matching the Premier League / Sky Sports convention.
            const formChars = (formById.get(row.lens_team_id)?.form ?? "")
              .split("")
              .reverse();

            return (
              <Link key={row.lens_team_id} href={`/team/${slug}`} className="block">
                <div
                  className="flex items-center py-3 transition-colors hover:bg-text-primary/[0.02]"
                  style={
                    isLeader
                      ? { background: `linear-gradient(90deg, ${colour}0c, transparent 50%)` }
                      : undefined
                  }
                >
                  {/* Position + badge + name — the pinned column. The team
                      colour bar rides on this cell rather than on the row, so
                      it stays visible once the stats scroll away. */}
                  <div
                    className={`${COL.team} ${STICKY_BG} flex items-center gap-2.5`}
                    style={{ borderLeft: `3px solid ${colour}` }}
                  >
                    <span className="w-5 shrink-0 font-mono text-[12px] font-black text-text-primary/35 text-center">
                      {row.position}
                    </span>
                    {row.badge_url && (
                      <Image
                        src={row.badge_url}
                        alt=""
                        width={20}
                        height={20}
                        className="object-contain shrink-0"
                      />
                    )}
                    <span className="text-[13px] font-bold text-text-primary/80 truncate">
                      {row.team_name}
                    </span>
                  </div>

                  {/* P */}
                  <span className={`${COL.p} font-mono text-[12px] font-semibold text-text-primary/40`}>
                    {row.played}
                  </span>

                  {/* W */}
                  <span className={`${COL.w} font-mono text-[12px] font-bold text-text-primary/55`}>
                    {row.won}
                  </span>

                  {/* GD */}
                  <span className={`${COL.gd} font-mono text-[12px] font-bold text-text-primary/45`}>
                    {row.gd > 0 ? `+${row.gd}` : row.gd}
                  </span>

                  {/* Form — last 5, oldest first */}
                  <div className={`${COL.form} flex items-center justify-center gap-1.5`}>
                    {formChars.map((ch, j) => {
                      const dot = FORM_DOT[ch];
                      if (!dot) return null;
                      return (
                        <div
                          key={j}
                          className="w-[18px] h-[18px] rounded-[4px] flex items-center justify-center"
                          style={{ background: dot.bg }}
                          title={dot.label}
                        >
                          <span className="text-[10px] font-bold text-black/60">{ch}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Pts */}
                  <span className={`${COL.pts} font-mono text-[16px] font-black text-text-primary/90`}>
                    {row.points}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Show more / less */}
        {hasMore && (
          <button
            onClick={() => setExpanded((v) => !v)}
            className="w-full py-2.5 font-mono text-[10px] font-semibold text-text-primary/30 hover:text-text-primary/50 transition-colors border-t border-text-primary/[0.04]"
          >
            {expanded ? "Show Less" : `Show All ${rows.length} Teams`}
          </button>
        )}
      </div>
    </div>
  );
}
