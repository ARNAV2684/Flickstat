import Link from "next/link";
import Image from "next/image";
import type { MatchProfile, MatchHeaderData, MatchHeaderSide, MatchHeaderFormItem } from "@/types/match";
import { displayTeamName, shortTeamName } from "@/lib/utils/team-name";
import { getMatchColours, lightenIfVisible } from "@/lib/utils/match-colors";
import { BackLink } from "@/components/match/back-link";
import { MatchHeaderGoals } from "@/components/match/match-header-goals";

/* Match header (Claude Design, Nov 2026). One glass card:
     top bar     back, competition, matchweek, date, kickoff, venue, status, share
     teams       crest, name, league position, last five results, score
     goals       each scorer with photo, linked to the game-state strip
     game state  who led when, between the goals
     impact      what the result did to the table
   Below 560px wide (a container query, so it holds wherever the card sits)
   names shorten, crests and score shrink, and the form chips drop their
   letters. Data: get_match_header (migration 0162). */

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;

/** greys-500, for a club with no colour on record. A hex rather than the
 *  class because the colours here go through lightenIfVisible and get alpha
 *  suffixes appended, which a CSS variable cannot do. */
const NEUTRAL_TEAM_HEX = "#727272";

/** Kickoff shown in the league's own clock. */
export const LEAGUE_TZ: Record<string, string> ={ EPL: "Europe/London", LALIGA: "Europe/Madrid" };

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

function dateParts(match: MatchProfile, header: MatchHeaderData | null) {
  const tz = LEAGUE_TZ[header?.competition.code ?? ""] ?? "UTC";
  const at = header?.kickoff_utc ? new Date(header.kickoff_utc) : new Date(`${match.match_date}T12:00:00Z`);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...o }).format(at);
  return {
    long: fmt({ weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(",", ""),
    short: fmt({ weekday: "short", day: "numeric", month: "short" }).replace(",", ""),
    time: header?.kickoff_utc ? fmt({ hour: "2-digit", minute: "2-digit", hour12: false }) : null,
  };
}

/* ─── Table impact, worded from the table straight after the match ─── */
interface Impact { side: "home" | "away"; badge: string; up: boolean | null; long: string; short: string }

function impactFor(sideKey: "home" | "away", side: MatchHeaderSide, name: string, short: string, header: MatchHeaderData): Impact | null {
  const pos = side.position_after;
  if (!pos) return null;
  const before = side.position_before;
  const t = header.table;
  const n = t.length;
  const row = (p: number) => t.find((r) => r.position === p);
  const me = row(pos);
  if (!me) return null;
  const moved = before == null ? 0 : before - pos; // > 0 climbed
  const up = moved > 0 ? true : moved < 0 ? false : null;
  const badge = `${up === true ? "▲" : up === false ? "▼" : "="} ${ordinal(pos)}`;
  const pts = (k: number) => (k === 1 ? "1 point" : `${k} points`);

  if (pos === 1) {
    const second = row(2);
    const gap = second ? me.points - second.points : 0;
    const lead = !second ? "" : gap === 0 ? `, level on points with ${displayTeamName(second.name)}` : `, ${pts(gap)} clear of ${displayTeamName(second.name)}`;
    return { side: sideKey, badge, up, long: `${name} ${before === 1 ? "stay" : "go"} top${lead}`, short: gap > 0 ? `${short} ${before === 1 ? "stay" : "go"} ${gap} pts clear` : `${short} ${before === 1 ? "stay" : "go"} top` };
  }

  const dropLine = n >= 18 ? row(n - 2) : undefined; // first relegation place
  const safety = n >= 18 ? row(n - 3) : undefined;   // last safe place
  const verb = up === true ? "climb to" : up === false ? "slip to" : "stay";
  if (dropLine && pos >= dropLine.position && safety) {
    const gap = safety.points - me.points;
    return { side: sideKey, badge, up, long: `${name} ${up === false ? "drop into" : "remain in"} the relegation zone${gap > 0 ? `, ${pts(gap)} from safety` : ""}`, short: `${short} ${up === false ? "drop into" : "stay in"} the drop zone` };
  }
  let tail = "";
  if (dropLine && pos >= n - 5) {
    const gap = me.points - dropLine.points;
    tail = `, ${pts(gap)} above the drop`;
  } else {
    const above = row(pos - 1);
    if (above) {
      const gap = above.points - me.points;
      tail = gap === 0 ? `, level on points with ${displayTeamName(above.name)}` : `, ${pts(gap)} behind ${displayTeamName(above.name)}`;
    }
  }
  const shortLine =
    up === true ? `${short} up to ${ordinal(pos)}`
    : up === false ? `${short} drop ${Math.abs(moved) === 1 ? "a place" : `${Math.abs(moved)} places`}`
    : `${short} stay ${ordinal(pos)}`;
  return { side: sideKey, badge, up, long: `${name} ${verb} ${ordinal(pos)}${tail}`, short: shortLine };
}

/* ─── Pieces ─── */
function Crest({ url, name, colour }: { url: string | null; name: string; colour: string }) {
  return (
    <div className="flex h-11 w-11 items-center justify-center @xl:h-16 @xl:w-16">
      {url ? (
        <Image src={url} alt={name} width={64} height={64}
          className="h-full w-full object-contain transition-transform hover:scale-105"
          style={{ filter: `drop-shadow(0 6px 14px ${colour}55)` }} />
      ) : (
        <span className="flex h-full w-full items-center justify-center rounded-full text-sm font-extrabold text-text-primary/80"
          style={{ background: `${colour}55`, boxShadow: `0 0 0 1px ${ink(0.12)}` }}>
          {name.slice(0, 3).toUpperCase()}
        </span>
      )}
    </div>
  );
}

function FormChip({ item, colour }: { item: MatchHeaderFormItem; colour: string }) {
  const bg = item.r === "W" ? `color-mix(in srgb, ${colour} 85%, transparent)` : item.r === "D" ? ink(0.22) : "rgba(229,72,77,0.7)";
  const title = `${item.r} ${item.score} ${item.is_home ? "v" : "at"} ${displayTeamName(item.opponent)}`;
  return (
    <span title={title}
      className="flex h-[7px] w-[7px] items-center justify-center rounded-[3px] font-mono text-[8px] font-bold leading-none text-white @xl:h-3.5 @xl:w-3.5"
      style={{ background: bg }}>
      <span className="hidden @xl:inline">{item.r}</span>
    </span>
  );
}

function TeamBlock({
  name, short, slug, badge, colour, side, info, align,
}: {
  name: string; short: string; slug: string; badge: string | null; colour: string;
  side: "home" | "away"; info: MatchHeaderSide | null; align: "start" | "end";
}) {
  const end = align === "end";
  return (
    <div className={`row-start-1 flex min-w-0 flex-col gap-2 @xl:gap-2.5 ${end ? "col-start-3 items-end text-right" : "col-start-1 items-start text-left"}`}>
      <Link href={`/team/${slug}`} aria-label={name}><Crest url={badge} name={name} colour={colour} /></Link>
      <Link href={`/team/${slug}`}
        className="text-balance text-[15px] font-extrabold leading-[1.1] hover:text-text-primary @xl:text-[22px]"
        style={{ color: side === "home" ? ink(1) : ink(0.85) }}>
        <span className="@xl:hidden">{short}</span>
        <span className="hidden @xl:inline">{name}</span>
      </Link>
      {info && (info.position_after || info.form.length > 0) && (
        <div className={`flex items-center gap-1.5 ${end ? "flex-row-reverse" : ""}`}>
          {info.position_after && (
            <span className="font-mono text-[9.5px] tracking-[1px] text-text-primary/45">{ordinal(info.position_after)}</span>
          )}
          <div className={`flex gap-[3px] ${end ? "flex-row-reverse" : ""}`}>
            {/* Oldest first, so the latest result sits nearest the score on both sides. */}
            {info.form.map((f, i) => <FormChip key={i} item={f} colour={colour} />)}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Header ─── */
interface Props {
  match: MatchProfile;
  header: MatchHeaderData | null;
}

export function MatchHeader({ match, header }: Props) {
  const played = match.home_score !== null && match.away_score !== null;
  const homeName = displayTeamName(match.home_team);
  const awayName = displayTeamName(match.away_team);
  const homeShort = shortTeamName(match.home_team);
  const awayShort = shortTeamName(match.away_team);

  // Crest glows and form use each club's own colour, lifted so dark kits read
  // on the dark card. The goal strip mixes both teams, so it uses the
  // clash-resolved pair (two red teams would otherwise be one colour).
  const homeColour = lightenIfVisible(match.home_colour ?? NEUTRAL_TEAM_HEX);
  const awayColour = lightenIfVisible(match.away_colour ?? NEUTRAL_TEAM_HEX);
  const { homeColor: clashHome, awayColor: clashAway } = getMatchColours(
    { primary: match.home_colour, secondary: match.home_colour_secondary },
    { primary: match.away_colour, secondary: match.away_colour_secondary },
  );
  const stripHome = lightenIfVisible(clashHome ?? NEUTRAL_TEAM_HEX);
  const stripAway = lightenIfVisible(clashAway ?? NEUTRAL_TEAM_HEX);

  const when = dateParts(match, header);
  const comp = header?.competition;
  const mw = header?.matchweek;
  const metaLong = [when.long, when.time, header?.venue].filter(Boolean).join(" · ");
  // On a phone the matchweek moves down to this line: next to the
  // competition name it pushed the eyebrow into the status chip.
  const metaShort = [mw != null ? `MW ${mw}` : null, when.short, header?.venue].filter(Boolean).join(" · ");

  const homeWon = played && match.home_score! > match.away_score!;
  const awayWon = played && match.away_score! > match.home_score!;
  const impacts = played && header
    ? [impactFor("home", header.home, homeName, homeShort, header), impactFor("away", header.away, awayName, awayShort, header)].filter(
        (x): x is Impact => x !== null,
      )
    : [];

  return (
    <div className="@container relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] shadow-[inset_0_1px_0_rgba(var(--fs-ink-rgb),0.05)]">
      {/* Ambient club colour, home from the left, away from the right */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[220px]"
        style={{
          background: `radial-gradient(60% 100% at 18% 0%, ${homeColour}1f, transparent 70%), radial-gradient(60% 100% at 82% 0%, ${awayColour}14, transparent 70%)`,
        }} />

      {/* ── Top bar ── */}
      <div className="relative flex items-center justify-between gap-3 border-b border-text-primary/[0.05] px-3.5 py-3 @xl:px-[18px] @xl:py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <BackLink variant="icon" />
          {comp?.badge_url && (
            <Image src={comp.badge_url} alt={comp.name} width={18} height={18} className="h-[18px] w-[18px] shrink-0 object-contain" />
          )}
          <div className="flex min-w-0 flex-col gap-[3px]">
            {/* Truncates rather than running into the status chip, should a
                competition name ever be too long for a phone. */}
            <span className="truncate font-mono text-[10px] uppercase tracking-[1px] text-text-primary/55 @xl:tracking-[2px]">
              {comp?.name ?? match.competition ?? "League"}
              {mw != null && <span className="hidden @xl:inline"> · Matchweek {mw}</span>}
            </span>
            <span className="truncate text-[11px] leading-tight text-text-primary/35">
              <span className="@xl:hidden">{metaShort}</span>
              <span className="hidden @xl:inline">{metaLong}</span>
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-text-primary/[0.08] bg-text-primary/[0.06] px-2.5 py-[5px] font-mono text-[9.5px] tracking-[1.2px] text-text-primary/80">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: played ? ink(0.45) : "var(--color-accent)" }} />
            <span className="@xl:hidden">{played ? "FT" : when.time ?? "UPCOMING"}</span>
            <span className="hidden @xl:inline">{played ? "FULL TIME" : when.time ? `KICK-OFF ${when.time}` : "UPCOMING"}</span>
          </span>
        </div>
      </div>

      {/* ── Teams and score ── */}
      <div className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-2.5 px-3.5 pb-3.5 pt-5 @xl:gap-x-6 @xl:px-7 @xl:pb-[18px] @xl:pt-[30px]">
        <TeamBlock name={homeName} short={homeShort} slug={match.home_team_slug} badge={match.home_badge_url}
          colour={homeColour} side="home" info={header?.home ?? null} align="start" />
        <div className="col-start-2 row-start-1 flex flex-col items-center gap-2 pt-1 @xl:pt-0.5">
          {played ? (
            <>
              <div className="flex items-center gap-2 font-mono text-[46px] font-black leading-[0.9] tracking-[-1px] tabular-nums @xl:gap-3.5 @xl:text-[72px]">
                <span style={{ color: awayWon ? ink(0.5) : ink(1) }}>{match.home_score}</span>
                <span className="font-normal" style={{ color: ink(0.18) }}>–</span>
                <span style={{ color: homeWon ? ink(0.5) : ink(1) }}>{match.away_score}</span>
              </div>
              {header?.ht && (
                <span className="whitespace-nowrap font-mono text-[9.5px] tracking-[1.2px] text-text-primary/35">
                  HT {header.ht.home}–{header.ht.away}
                </span>
              )}
            </>
          ) : (
            <>
              <span className="font-mono text-[28px] font-black leading-none text-text-primary/30 @xl:text-[40px]">vs</span>
              {when.time && <span className="font-mono text-[10px] tracking-[1.2px] text-text-primary/45">{when.short}</span>}
            </>
          )}
        </div>
        <TeamBlock name={awayName} short={awayShort} slug={match.away_team_slug} badge={match.away_badge_url}
          colour={awayColour} side="away" info={header?.away ?? null} align="end" />
      </div>

      {/* ── Goals + game state ── */}
      {played && header && (
        <MatchHeaderGoals goals={header.goals} homeColour={stripHome} awayColour={stripAway} homeName={homeShort} awayName={awayShort} />
      )}

      {/* ── Table impact ── */}
      {impacts.length > 0 && (
        <div className="relative flex flex-wrap gap-1.5 border-t border-text-primary/[0.05] px-3.5 pb-3.5 pt-3 @xl:px-7 @xl:pb-4">
          {impacts.map((im, i) => (
            <div key={i} className="flex items-center gap-2 rounded-full border border-text-primary/[0.06] px-3 py-[7px]">
              <span className="whitespace-nowrap font-mono text-[10px]"
                style={{ color: im.up === true ? (im.side === "home" ? stripHome : stripAway) : im.up === false ? "rgba(229,72,77,0.9)" : ink(0.5) }}>
                {im.badge}
              </span>
              <span className="text-[11px] font-medium leading-tight text-text-primary/70">
                <span className="@xl:hidden">{im.short}</span>
                <span className="hidden @xl:inline">{im.long}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
