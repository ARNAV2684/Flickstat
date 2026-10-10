"use client";

import Image from "next/image";
import Link from "next/link";
import type { FormTableRow, MatchWithTeams } from "@/types/team";
import type { MatchXgTotals } from "@/lib/queries/landing";
import { LeagueFilter } from "@/components/ui/league-filter";
import { LeagueBadge } from "@/components/home/league-badge";
import { useLeagueScope } from "@/lib/home/league-scope";
import { KickoffStamp } from "@/components/ui/local-time";

/**
 * "Results and what's next" — the Matchweek section.
 *
 * Ported from the Flickstat Matchweek design comp (Matchweek.dc.html in the
 * "Interactive player stats redesign" Claude Design project): one full-width
 * panel holding a Played block (result cards with scores, xG footer and a
 * winner-coloured accent bar) and a Coming up block (the next fixture as a
 * large glowing VS card, the rest as compact fixture cards with last-5 form
 * dots).
 *
 * Card surfaces follow the comp's two lighting models — see fixtureSurface()
 * and resultSurface(). Fixtures are lit from both ends by the two clubs;
 * results from one corner by the winner.
 *
 * Data notes vs the comp:
 *  - Crests are real badge images inside the comp's colour-tinted badge
 *    frame; the tinted initial letter remains the no-badge fallback.
 *  - Kickoff times aren't in the fixtures payload, so cards carry the
 *    date only.
 *  - Form dots come from get_team_form_table (most recent first), reversed
 *    to read oldest -> newest.
 *
 * League-filterable like the other home sections (`lib/home/league-scope`):
 * `upcoming`/`results` are always this route's own competition, fetched
 * server-side. Picking a different league with real data navigates there
 * (see league-scope.tsx); picking one without data yet swaps this panel for
 * an inert "not live yet" notice, same as the sample cards elsewhere on the
 * page — no placeholder fixtures are fabricated for it.
 */

function formatDate(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

/** "22 – 29 Aug" across the shown window; cross-month reads "30 Aug – 6 Sep". */
function rangeLabel(dates: string[]): string | null {
  if (dates.length === 0) return null;
  const sorted = [...dates].sort();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const parts = (iso: string) => {
    const d = new Date(iso + "T12:00:00Z");
    return [d.getUTCDate(), months[d.getUTCMonth()]] as const;
  };
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first === last) {
    const [d, m] = parts(first);
    return `${d} ${m}`;
  }
  const [fd, fm] = parts(first);
  const [ld, lm] = parts(last);
  return fm === lm ? `${fd} \u2013 ${ld} ${lm}` : `${fd} ${fm} \u2013 ${ld} ${lm}`;
}

function matchSlug(m: MatchWithTeams): string {
  const home = m.home_team.toLowerCase().replace(/\s+/g, "-");
  const away = m.away_team.toLowerCase().replace(/\s+/g, "-");
  return `${home}-vs-${away}-${m.match_date}`;
}

/* ── Short display names ──
 * Long team names ("Manchester City", "Nottingham Forest") overflow the
 * big Next-up columns and tight card rows. Full names stay in the URL
 * slug — these are only for display. */
const SHORT_NAMES: Record<string, string> = {
  "Manchester United": "Man Utd",
  "Manchester City": "Man City",
  "Wolverhampton Wanderers": "Wolves",
  "Tottenham Hotspur": "Spurs",
  "Newcastle United": "Newcastle",
  "Nottingham Forest": "Nott'm Forest",
  "Brighton and Hove Albion": "Brighton",
  "Brighton & Hove Albion": "Brighton",
  "West Ham United": "West Ham",
  "Leicester City": "Leicester",
  "Ipswich Town": "Ipswich",
  "Crystal Palace": "C. Palace",
  "AFC Bournemouth": "Bournemouth",
  "Aston Villa": "A. Villa",
  "Liverpool FC": "Liverpool",
  "Chelsea FC": "Chelsea",
  "Brentford FC": "Brentford",
  "Everton FC": "Everton",
  "Fulham FC": "Fulham",
  "Sunderland AFC": "Sunderland",
  "Burnley FC": "Burnley",
  "Leeds United": "Leeds",
};

function shortName(name: string): string {
  return SHORT_NAMES[name] ?? name;
}

/* ── Near-black club colours (Newcastle) would vanish against the dark
 * card, so lift luminance rather than substituting a different colour. */
function readable(hex: string | null | undefined): string {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return hex ?? "#888888";
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum >= 0.16) return hex;
  const k = 0.42;
  r = Math.round(r + (255 - r) * k);
  g = Math.round(g + (255 - g) * k);
  b = Math.round(b + (255 - b) * k);
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}

/* Colour-tinted badge frame from the comp: low-alpha fill, mid-alpha ring,
 * soft outer glow — all keyed off the club's primary colour. */
function crestFrame(colour: string | null | undefined) {
  const c = readable(colour);
  return {
    background: `${c}26`,
    border: `1px solid ${c}55`,
    boxShadow: `0 0 12px ${c}2e`,
  } as const;
}

/* Raw club colour for the low-alpha washes. `readable()` lifts near-black
 * colours for legibility, which is right for a bright accent stop but wrong
 * for a 5–15% tint, where the hue is the whole point and the lift only
 * desaturates it. The comp uses the two deliberately. */
function rawColour(hex: string | null | undefined): string {
  return hex && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#888888";
}

/* ── Card surfaces from the Matchweek comp ──
 * Fixture cards are lit from both ends: each club's colour bleeds in from its
 * own side of a 135° sweep and the two meet over a near-black centre. Result
 * cards are lit from one corner only, by whoever won.
 *
 * The comp is dark-only and hardcodes #0a0a0a as the colour the tints resolve
 * into. This app has a real light theme, so that neutral is `--fx-base`,
 * declared on the card and flipped by the `dark:` variant — otherwise every
 * fixture card would be a black slab on the light paper. */
function fixtureSurface(home: string | null, away: string | null) {
  const hc = rawColour(home);
  const ac = rawColour(away);
  return {
    background:
      `linear-gradient(135deg, ${hc}26 0%, ${hc}0d 30%, var(--fx-base) 52%, ${ac}0d 74%, ${ac}26 100%)`,
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05), 0 0 22px rgba(0,0,0,0.35)",
  } as const;
}

/** Opposing corner glows, keyed off the lifted colours so dark kits still register. */
function fixtureGlow(home: string | null, away: string | null): string {
  const hr = readable(home);
  const ar = readable(away);
  return (
    `radial-gradient(90% 110% at 0% 0%, ${hr}22 0%, transparent 60%), ` +
    `radial-gradient(90% 110% at 100% 100%, ${ar}22 0%, transparent 60%)`
  );
}

/** Foot bar: bright at both ends (each club), washed out through the middle. */
function fixtureAccent(home: string | null, away: string | null): string {
  const hc = rawColour(home);
  const ac = rawColour(away);
  return `linear-gradient(90deg, ${readable(hc)}cc 0%, ${hc}33 35%, ${ac}33 65%, ${readable(ac)}cc 100%)`;
}

function resultSurface(winner: string | null) {
  if (!winner) {
    return {
      background: "var(--fx-base)",
      boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
    } as const;
  }
  const w = rawColour(winner);
  return {
    background: `linear-gradient(150deg, ${w}2e 0%, ${w}12 38%, var(--fx-base) 78%)`,
    boxShadow: `inset 0 1px 0 rgba(255,255,255,0.06), 0 0 24px ${w}18`,
  } as const;
}

const CARD =
  "relative overflow-hidden rounded-xl border border-text-primary/[0.06] " +
  "[--fx-base:#ffffff] dark:[--fx-base:#0a0a0a] " +
  "transition-colors duration-300 hover:border-text-primary/[0.12]";

/* ── Last-5 form dots ── */
const FORM_BG: Record<string, string> = {
  W: "rgba(74,222,128,0.85)",
  D: "rgba(160,160,170,0.5)",
  L: "rgba(248,113,113,0.7)",
};

function FormDots({ form, size }: { form?: string; size: number }) {
  if (!form) return null;
  return (
    <div className="flex shrink-0" style={{ gap: size === 18 ? 4 : 3 }}>
      {/* Stored most-recent-first; reversed so dots read oldest -> newest */}
      {form.split("").reverse().map((ch, i) => (
        <span
          key={i}
          className="inline-flex items-center justify-center rounded-[4px]"
          style={{
            width: size,
            height: size,
            fontFamily: "var(--font-outfit)",
            fontSize: size - 7,
            fontWeight: 700,
            color: "rgba(0,0,0,0.6)",
            background: FORM_BG[ch] ?? FORM_BG.D,
          }}
        >
          {ch}
        </span>
      ))}
    </div>
  );
}

interface CrestProps {
  src: string | null;
  name: string;
  colour: string | null;
  size: number;
}

function Crest({ src, name, colour, size }: CrestProps) {
  const fs = size >= 34 ? 16 : 11;
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg"
      style={{ width: size, height: size, ...crestFrame(colour) }}
    >
      {src ? (
        <Image src={src} alt="" width={Math.round(size * 0.72)} height={Math.round(size * 0.72)} className="object-contain" />
      ) : (
        <span className="font-mono font-extrabold leading-none text-white/90" style={{ fontSize: fs }}>
          {name.charAt(0)}
        </span>
      )}
    </span>
  );
}

/* ── Played result card ── */
function ResultCard({ m, xg }: { m: MatchWithTeams; xg?: MatchXgTotals }) {
  const hg = m.home_score ?? 0;
  const ag = m.away_score ?? 0;
  const homeWon = hg > ag;
  const awayWon = ag > hg;
  const winnerColour = homeWon ? m.home_colour : awayWon ? m.away_colour : null;

  return (
    <Link
      href={`/match/${matchSlug(m)}`}
      className={`${CARD} flex flex-col gap-3 p-3.5 pb-0`}
      style={resultSurface(winnerColour)}
    >
      {/* Single corner glow — the winner lights the card from top-left. A draw
          gets a neutral sheen so the card isn't flat, but stays uncoloured. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: winnerColour
            ? `radial-gradient(130% 100% at 0% 0%, ${rawColour(winnerColour)}30 0%, transparent 58%)`
            : "radial-gradient(130% 100% at 0% 0%, rgba(255,255,255,0.02) 0%, transparent 58%)",
        }}
      />

      <div className="relative flex items-center justify-between gap-2">
        <span className="whitespace-nowrap font-mono text-[12px] uppercase tracking-[1.4px] text-text-primary/30">
          {formatDate(m.match_date)}
        </span>
        <span className="rounded-full border border-text-primary/[0.07] px-2 py-[3px] font-mono text-[8.5px] font-bold uppercase tracking-[1.2px] text-text-primary/40">
          Full time
        </span>
      </div>

      <div className={`relative flex flex-col gap-2.5 ${xg ? "" : "pb-3.5"}`}>
        <div className="flex items-center gap-[11px]">
          <Crest src={m.home_badge} name={shortName(m.home_team)} colour={m.home_colour} size={26} />
          <span className={`min-w-0 flex-1 truncate text-[13px] tracking-[-0.01em] ${homeWon ? "font-extrabold text-text-primary/90" : "font-bold text-text-primary/45"}`}>
            {shortName(m.home_team)}
          </span>
          <span className={`shrink-0 font-mono text-[20px] font-black leading-none tabular-nums ${awayWon ? "text-text-primary/40" : "text-text-primary/95"}`}>
            {hg}
          </span>
        </div>
        <div className="flex items-center gap-[11px]">
          <Crest src={m.away_badge} name={shortName(m.away_team)} colour={m.away_colour} size={26} />
          <span className={`min-w-0 flex-1 truncate text-[13px] tracking-[-0.01em] ${awayWon ? "font-extrabold text-text-primary/90" : "font-bold text-text-primary/45"}`}>
            {shortName(m.away_team)}
          </span>
          <span className={`shrink-0 font-mono text-[20px] font-black leading-none tabular-nums ${homeWon ? "text-text-primary/40" : "text-text-primary/95"}`}>
            {ag}
          </span>
        </div>
      </div>

      {xg && (
        <div className="relative mt-auto flex items-center justify-between gap-2 border-t border-text-primary/[0.04] pb-4 pt-2.5">
          <span className="font-mono text-[9px] font-bold uppercase tracking-[1.4px] text-text-primary/25">xG</span>
          <span className="font-mono text-[11px] font-bold tracking-[0.5px] tabular-nums text-text-primary/55">
            {xg.home.toFixed(2)} &ndash; {xg.away.toFixed(2)}
          </span>
        </div>
      )}

      {/* Winner-coloured accent bar pinned along the card foot. Full-bleed and
          3px in the comp — the inset 2px version read as a hairline artefact
          rather than a deliberate edge. Dim club colour at both ends, lifted
          colour through the middle so dark kits still carry. */}
      <div
        aria-hidden
        className="absolute bottom-0 left-0 right-0 h-[3px]"
        style={{
          background: winnerColour
            ? `linear-gradient(90deg, ${rawColour(winnerColour)}20, ${readable(winnerColour)}cc, ${rawColour(winnerColour)}20)`
            : "linear-gradient(90deg, transparent, rgba(255,255,255,0.10), transparent)",
        }}
      />
    </Link>
  );
}

/* ── Coming up: the featured next fixture ── */
function NextUpCard({
  m,
  homeForm,
  awayForm,
}: {
  m: MatchWithTeams;
  homeForm?: string;
  awayForm?: string;
}) {
  return (
    <Link
      href={`/match/${matchSlug(m)}`}
      className={`${CARD} flex flex-col sm:col-span-2`}
      style={fixtureSurface(m.home_colour, m.away_colour)}
    >
      {/* Corner glows bleed from each side's club colour */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: fixtureGlow(m.home_colour, m.away_colour) }}
      />

      <div className="relative flex items-center justify-between gap-2.5 px-4 pt-4 md:px-[18px]">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-accent opacity-85">
          Next up
        </p>
        <span className="whitespace-nowrap font-mono text-[9.5px] uppercase tracking-[1.4px] text-text-primary/40">
          {/* Date and time both come from KickoffStamp so they cannot be read
              off different clocks — see its docstring. The separator lives on
              the time's ::before, so it disappears with it on a match that has
              no kickoff recorded. */}
          <KickoffStamp
            matchDate={m.match_date}
            kickoffUtc={m.kickoff_utc}
            timeClassName="text-text-primary/70 before:mx-1 before:text-text-primary/25 before:content-['·']"
          />
        </span>
      </div>

      <div className="relative flex min-h-[96px] flex-1 items-center gap-2.5 px-4 py-[18px] sm:gap-[18px] md:px-[18px]">
        <div className="flex min-w-0 flex-1 flex-col items-end gap-[9px]">
          <span className="max-w-full truncate text-right text-[16px] font-extrabold tracking-[-0.02em] text-text-primary/95 sm:text-[19px]">
            {shortName(m.home_team)}
          </span>
          <FormDots form={homeForm} size={18} />
        </div>

        <Crest src={m.home_badge} name={shortName(m.home_team)} colour={m.home_colour} size={40} />
        <span className="shrink-0 font-mono text-[13px] font-bold tracking-[1.5px] text-text-primary/30">
          VS
        </span>
        <Crest src={m.away_badge} name={shortName(m.away_team)} colour={m.away_colour} size={40} />

        <div className="flex min-w-0 flex-1 flex-col items-start gap-[9px]">
          <span className="max-w-full truncate text-[16px] font-extrabold tracking-[-0.02em] text-text-primary/95 sm:text-[19px]">
            {shortName(m.away_team)}
          </span>
          <FormDots form={awayForm} size={18} />
        </div>
      </div>

      <div className="relative flex items-center justify-center px-4 pb-4 md:px-[18px]">
        <span className="font-mono text-[9px] uppercase tracking-[1.4px] text-text-primary/25">
          Form &middot; last 5
        </span>
      </div>

      {/* Was a flat coral bar — the comp keys it to the two clubs instead, so
          the card's foot echoes the same two-team story as its background. */}
      <div
        aria-hidden
        className="h-[2px]"
        style={{ background: fixtureAccent(m.home_colour, m.away_colour) }}
      />
    </Link>
  );
}

/* ── Coming up: compact fixture card ── */
function FixtureCard({
  m,
  homeForm,
  awayForm,
}: {
  m: MatchWithTeams;
  homeForm?: string;
  awayForm?: string;
}) {
  const rows = [
    { name: shortName(m.home_team), form: homeForm },
    { name: shortName(m.away_team), form: awayForm },
  ];

  return (
    <Link
      href={`/match/${matchSlug(m)}`}
      className={`${CARD} flex min-h-[150px] flex-col gap-3 p-3.5`}
      style={fixtureSurface(m.home_colour, m.away_colour)}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: fixtureGlow(m.home_colour, m.away_colour) }}
      />

      <div className="relative flex items-center justify-between gap-2">
        <span className="whitespace-nowrap font-mono text-[12px] uppercase tracking-[1.4px] text-text-primary/30">
          <KickoffStamp
            matchDate={m.match_date}
            kickoffUtc={m.kickoff_utc}
            timeClassName="text-text-primary/60 before:mx-1 before:text-text-primary/20 before:content-['·']"
          />
        </span>
      </div>

      <div className="relative flex flex-col gap-2.5">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-[11px]">
            <Crest
              src={i === 0 ? m.home_badge : m.away_badge}
              name={r.name}
              colour={i === 0 ? m.home_colour : m.away_colour}
              size={26}
            />
            <span className="min-w-0 flex-1 truncate text-[13px] font-bold tracking-[-0.01em] text-text-primary/[0.88]">
              {r.name}
            </span>
            <FormDots form={r.form} size={15} />
          </div>
        ))}
      </div>

      {/* Same two-club foot bar as the Next up card, so the Coming up grid
          reads as one family rather than one hero plus plain siblings. */}
      <div
        aria-hidden
        className="absolute bottom-0 left-0 right-0 h-[2px]"
        style={{ background: fixtureAccent(m.home_colour, m.away_colour) }}
      />
    </Link>
  );
}

/* ── Section wrapper ──
 * One full-width panel replacing the old paired Results / Upcoming cards.
 * Sub-sections hide individually; the whole thing hides when the route's own
 * league has neither played matches nor scheduled ones. */
interface Props {
  /** This route's own competition — always real data, never swapped by the
   *  in-page league filter (picking a different live league navigates away
   *  instead; see lib/home/league-scope.tsx). */
  upcoming: MatchWithTeams[];
  results: MatchWithTeams[];
  /** Last-5 form per team (get_team_form_table), joined by team name. */
  formTable?: FormTableRow[];
  /** Per-match Understat xG totals keyed by lens_match_id. */
  xgByMatch?: Record<string, MatchXgTotals>;
  /** Feeds the mono eyebrow above the heading, e.g. "Premier League · 2025/26". */
  competitionName: string;
  seasonLabel?: string;
}

export function FixturesSection({
  upcoming,
  results,
  formTable = [],
  xgByMatch = {},
  competitionName,
  seasonLabel,
}: Props) {
  const { league, setLeague } = useLeagueScope();

  // Empty-state only applies while viewing this route's own (live) league —
  // a placeholder league selection always has something to show (the notice
  // below), regardless of whether this route's fixtures happen to be empty.
  if (results.length === 0 && upcoming.length === 0) return null;

  const label = `${competitionName}${seasonLabel ? ` · ${seasonLabel}` : ""}`;

  // Form lookup by every plausible key shape the two tables might join on.
  const formByName = new Map<string, string>();
  for (const f of formTable) {
    formByName.set(f.team_name.toLowerCase(), f.form);
    formByName.set(f.normalized_name.toLowerCase(), f.form);
  }
  const formOf = (name: string): string | undefined =>
    formByName.get(name.toLowerCase()) ?? formByName.get(name.toLowerCase().replace(/\s+/g, "-"));

  const range = rangeLabel([
    ...results.map((r) => r.match_date),
    ...upcoming.map((u) => u.match_date),
  ]);

  const [nextUp, ...rest] = upcoming;

  return (
    <div className="flex w-full flex-col gap-5 rounded-[16px] border border-text-primary/[0.04] bg-text-primary/[0.012] p-5 md:gap-[22px] md:p-7">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex flex-col gap-2.5">
          {label && (
            <p className="font-mono text-[10px] font-bold uppercase tracking-[2.5px] text-text-primary/30">
              {label}
            </p>
          )}
          <div className="flex items-baseline gap-2">
            <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-text-primary/90">
              Results and what&apos;s next
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {range && (
            <p className="hidden whitespace-nowrap font-mono text-[10px] uppercase tracking-[2px] text-text-primary/30 sm:block">
              {range}
            </p>
          )}
          <LeagueFilter
            variant="compact"
            value={league}
            onChange={setLeague}
            label="Filter fixtures by league"
            className="md:hidden"
          />
          <LeagueBadge className="hidden md:inline-flex" />
        </div>
      </div>

        {/* Played */}
        {results.length > 0 && (
          <>
            <div className="flex items-center gap-3">
              <p className="whitespace-nowrap font-mono text-[9.5px] font-bold uppercase tracking-[2px] text-text-primary/35">
                Played
              </p>
              <div className="h-px flex-1 bg-text-primary/[0.05]" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {results.map((m, i) => (
                <ResultCard key={i} m={m} xg={xgByMatch[m.lens_match_id]} />
              ))}
            </div>
          </>
        )}

        {/* Coming up */}
        {upcoming.length > 0 && (
          <>
            <div className="flex items-center gap-3 pt-1">
              <p className="whitespace-nowrap font-mono text-[9.5px] font-bold uppercase tracking-[2px] text-text-primary/35">
                Coming up
              </p>
              <div className="h-px flex-1 bg-text-primary/[0.05]" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {nextUp && (
                <NextUpCard m={nextUp} homeForm={formOf(nextUp.home_team)} awayForm={formOf(nextUp.away_team)} />
              )}
              {rest.map((m, i) => (
                <FixtureCard key={i} m={m} homeForm={formOf(m.home_team)} awayForm={formOf(m.away_team)} />
              ))}
            </div>
          </>
        )}
    </div>
  );
}
