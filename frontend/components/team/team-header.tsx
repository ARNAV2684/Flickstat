import Image from "next/image";
import Link from "next/link";

import type { MatchWithTeams, StandingsRow, TeamProfile } from "@/types/team";
import { ScrollFade } from "@/components/ui/scroll-fade";
import { VenueIcon } from "@/components/player/venue-icon";
import {
  cleanSheets,
  headerStats,
  lastFive,
  ordinal,
  positionContext,
} from "./team-header-model";

interface Props {
  team: TeamProfile;
  /**
   * This club's row in the standings for the season the page is showing.
   *
   * The record used to come off `team`, which get_team_by_slug computes with
   * no competition or season filter at all: it sums every finished match the
   * club has ever played and ranks it against every club in the database. So
   * Manchester City's header read "25W 9D 6L" (two seasons added together)
   * and Real Madrid was "24th", a position that does not exist in a
   * twenty-team league, because the ranking pool was both leagues at once.
   *
   * get_league_standings is already scoped, and the standings tab on this
   * same page was reading the correct table while the header above it
   * disagreed. Passing that row keeps the two in step by construction.
   */
  standing?: StandingsRow;
  /** The whole scoped table, so a rank can be shown against its field. */
  standings?: StandingsRow[];
  /** Scoped fixtures, for the form strip and the clean-sheet count. */
  matches?: MatchWithTeams[];
  /** Season the page is scoped to, e.g. "2026/27". Was hardcoded "2025/26". */
  seasonLabel?: string;
  /**
   * Competition for the SELECTED season, not the club's current league.
   *
   * This line used to read `team.league`, which records where a club plays
   * now and has no season attached. On a relegated club's page that pairs
   * the wrong two facts: Burnley's only season here is 2025/26, when they
   * were in the Premier League, but `team.league` now says Championship.
   */
  competitionName?: string;
}

/**
 * TEAM HEADER
 *
 * Built to read as the same object as the player header, which is three
 * stacked ideas: who this is, their headline numbers, and where those numbers
 * sit against everyone else. The team page previously stopped after the first
 * two, and spent three of its five tiles on wins, draws and losses while
 * omitting points entirely.
 *
 * MOBILE FIRST. Both horizontal rows (the tiles and the form strip) scroll
 * with ScrollFade rather than wrapping or shrinking, so a 375px phone shows
 * full-size tiles that recede at the edge instead of six cramped ones. The
 * position block and the form strip stack below 640px and sit side by side
 * above it.
 */
export function TeamHeader({
  team,
  standing,
  standings = [],
  matches = [],
  seasonLabel = "2025/26",
  competitionName,
}: Props) {
  const colour = team.colour_primary ?? "#ffffff";

  const form = lastFive(matches, team.name);
  const cs = matches.length > 0 ? cleanSheets(matches, team.name) : null;
  const stats = headerStats(standing, team, cs);
  const pos = positionContext(standings, standing?.position ?? team.league_position);
  const played = standing?.played ?? team.played;
  const record = standing
    ? `${standing.won}W ${standing.drawn}D ${standing.lost}L`
    : `${team.wins}W ${team.draws}D ${team.losses}L`;

  return (
    <div
      className="relative rounded-[var(--radius-card)] overflow-hidden p-5 pb-5"
      style={{
        border: `1px solid ${colour}28`,
        boxShadow: `inset 0 1px 0 rgba(var(--fs-ink-rgb),0.06), 0 4px 32px ${colour}20, 0 0 60px ${colour}10`,
      }}
    >
      {/* Layer 1: solid team-colour base */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: colour }} />

      {/* Layer 2: dark glass overlay, lighter on the badge side so the colour
          shows through, heavier on the text side so it stays readable */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(110deg,
            rgba(10,10,15,0.40) 0%,
            rgba(10,10,15,0.72) 28%,
            rgba(10,10,15,0.88) 55%,
            rgba(10,10,15,0.93) 100%
          )`,
        }}
      />

      {/* Layer 3: frost sheen */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 60% 80% at 18% 0%, rgba(var(--fs-ink-rgb),0.10) 0%, transparent 55%),
            linear-gradient(180deg, rgba(var(--fs-ink-rgb),0.06) 0%, rgba(var(--fs-ink-rgb),0.01) 30%, transparent 60%)
          `,
        }}
      />

      {/* Layer 4: grain */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.04] mix-blend-overlay"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
        }}
      />

      {/* Layer 5: bottom team colour glow line */}
      <div
        className="absolute bottom-0 left-0 right-0 h-px pointer-events-none"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${colour}80 50%, transparent 100%)`,
        }}
      />

      {/* Layer 2 keeps this card dark in both site themes, so `dark:` variants
          inside it must resolve as dark too. VenueIcon in particular inverts
          its artwork for the light theme and would vanish against this glass. */}
      <div className="relative dark">
        {/* Identity */}
        <div className="flex items-center gap-3">
          {team.badge_url ? (
            <Image
              src={team.badge_url}
              alt={team.name}
              width={52}
              height={52}
              className="w-[52px] h-[52px] shrink-0 object-contain"
              style={{ filter: `drop-shadow(0 0 12px ${colour}50)` }}
            />
          ) : (
            <div
              className="w-[52px] h-[52px] shrink-0 rounded-full bg-white/[0.04] border-2 flex items-center justify-center text-white/40 text-xl font-bold"
              style={{ borderColor: `${colour}50`, boxShadow: `0 0 20px ${colour}30` }}
            >
              {team.name.charAt(0)}
            </div>
          )}

          <div className="min-w-0">
            {/* This card's own dark glass overlay (layer 2) always stays dark
                regardless of site theme, so its text stays literal white. */}
            <h1 className="text-2xl font-bold text-white whitespace-pre-line leading-tight">
              {team.name}
            </h1>
            <p className="text-white/55 text-[13px] mt-1">
              {competitionName ?? team.league ?? "League"}
              {` · ${seasonLabel}`}
              {played > 0 ? ` · ${played} ${played === 1 ? "match" : "matches"}` : ""}
            </p>
          </div>
        </div>

        {/* Key numbers, in the player page's tile language: mono black value
            over a mono caps label, one accent tile for the headline number. */}
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/35 mt-5">
          Key numbers
        </p>

        <ScrollFade className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {stats.map((s) => (
            <div
              key={s.label}
              className="relative shrink-0 min-w-[88px] sm:flex-1 sm:min-w-0 rounded-xl px-2.5 pt-3.5 pb-3 text-center overflow-hidden"
              style={
                s.accent
                  ? {
                      background: `${colour}1f`,
                      border: `1px solid ${colour}38`,
                      boxShadow: `inset 0 1px 0 rgba(var(--fs-ink-rgb),0.06), 0 0 18px ${colour}20`,
                    }
                  : {
                      background: "rgba(var(--fs-ink-rgb),0.035)",
                      border: "1px solid rgba(var(--fs-ink-rgb),0.06)",
                      boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.04)",
                    }
              }
            >
              <span
                className="block font-mono font-black text-[22px] leading-none tabular-nums"
                style={
                  s.accent
                    ? { color: colour, textShadow: `0 0 12px ${colour}60` }
                    : { color: "#e8e8e8" }
                }
              >
                {s.value}
              </span>
              <span className="block mt-2 font-mono text-[10px] uppercase tracking-[0.09em] text-white/45 whitespace-nowrap">
                {s.label}
              </span>
            </div>
          ))}
        </ScrollFade>

        {/* Where that sits, and recent form. The player header answers
            "compared to what" with a percentile band; a league club already
            has a field of twenty, so the rank is shown against it directly,
            with the gaps that make it mean something. */}
        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4">
          {pos && (
            <div
              className="rounded-xl px-4 py-3"
              style={{
                background: "rgba(var(--fs-ink-rgb),0.035)",
                border: "1px solid rgba(var(--fs-ink-rgb),0.06)",
              }}
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/35">
                League position
              </p>

              <div className="flex items-baseline gap-2 mt-1.5">
                <span
                  className="font-mono font-black text-[30px] leading-none tabular-nums"
                  style={{ color: colour, textShadow: `0 0 14px ${colour}55` }}
                >
                  {ordinal(pos.position)}
                </span>
                <span className="text-white/45 text-[12px] font-semibold">of {pos.fieldSize}</span>
                <span className="text-white/35 text-[12px] font-mono ml-auto tabular-nums">
                  {record}
                </span>
              </div>

              {/* The field as a rail: one tick per club, this one lit, so the
                  rank reads as a position in a race rather than a number. */}
              <div className="flex gap-[3px] mt-3" aria-hidden="true">
                {Array.from({ length: pos.fieldSize }, (_, i) => {
                  const here = i + 1 === pos.position;
                  return (
                    <span
                      key={i}
                      className="h-[5px] flex-1 rounded-full"
                      style={{
                        background: here ? colour : "rgba(255,255,255,0.10)",
                        boxShadow: here ? `0 0 10px ${colour}90` : undefined,
                      }}
                    />
                  );
                })}
              </div>

              <p className="text-white/45 text-[12px] mt-2.5">
                {pos.pointsOffTop === 0
                  ? "Top of the table"
                  : `${pos.pointsOffTop} ${pos.pointsOffTop === 1 ? "point" : "points"} off top`}
                {pos.pointsClearOfNext !== null
                  ? ` · ${pos.pointsClearOfNext} clear of ${ordinal(pos.position + 1)}`
                  : ""}
              </p>
            </div>
          )}

          {form.length > 0 && (
            <div
              className="rounded-xl px-4 py-3"
              style={{
                background: "rgba(var(--fs-ink-rgb),0.035)",
                border: "1px solid rgba(var(--fs-ink-rgb),0.06)",
              }}
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/35">
                Last {form.length}
              </p>

              <ScrollFade className="flex gap-1.5 mt-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {form.map((m) => (
                  <Link
                    key={m.lensMatchId}
                    href={`/match/${m.lensMatchId}`}
                    className="shrink-0 w-[58px] rounded-lg px-1.5 pt-2 pb-1.5 text-center transition-colors hover:bg-white/[0.06]"
                    style={{
                      background: "rgba(var(--fs-ink-rgb),0.03)",
                      border: "1px solid rgba(var(--fs-ink-rgb),0.06)",
                    }}
                    title={`${m.result} ${m.score} v ${m.opponent}`}
                  >
                    <span className="flex items-center justify-center gap-1">
                      {m.opponentBadge ? (
                        <Image
                          src={m.opponentBadge}
                          alt={m.opponent}
                          width={20}
                          height={20}
                          className="w-5 h-5 object-contain"
                        />
                      ) : (
                        <span className="w-5 h-5 rounded-full bg-white/[0.07] flex items-center justify-center text-[9px] text-white/50">
                          {m.opponent.charAt(0)}
                        </span>
                      )}
                      {m.venue && (
                        <VenueIcon venue={m.venue === "home" ? "H" : "A"} on size={16} />
                      )}
                    </span>

                    <span className="block font-mono text-[12px] tabular-nums text-white/80 mt-1.5">
                      {m.score}
                    </span>

                    {/* Result as a colour bar rather than a letter: five of
                        them read as a shape at a glance, which is the whole
                        point of a form strip. */}
                    <span
                      className="block h-[3px] rounded-full mt-1.5"
                      style={{
                        background:
                          m.result === "W"
                            ? "#4CAF50"
                            : m.result === "L"
                              ? "#F44336"
                              : "rgba(255,255,255,0.35)",
                      }}
                    />
                  </Link>
                ))}
              </ScrollFade>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
