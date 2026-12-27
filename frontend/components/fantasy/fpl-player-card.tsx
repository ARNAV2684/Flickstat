import Link from "next/link";
import type { FplSquadPlayer } from "@/lib/queries/fpl-team";
import type { FplPillFixture } from "@/lib/utils/fpl-fixtures";
import {
  FplPitchChip,
  FplPitchFigure,
  FplPitchPlate,
  FplPlateCell,
  FplPlateFixtures,
} from "./fpl-pitch-player";
import { fplFlag, type FplFlagLevel } from "./fpl-squad-signals";
import sizing from "./pitch-type.module.css";

/**
 * One player on the pitch: his cut-out and crest standing on the grass, and a
 * plate under him with his name, this gameweek, and the next two.
 *
 * NO TRANSFER OR REMOVE CONTROLS, deliberately. FPL's own card carries a swap
 * arrow and a cross; ours cannot, because this view is a read-only mirror of a
 * team held on FPL's servers and we have no authenticated write path to it.
 * Rendering controls that cannot act would be a lie about what the page does —
 * worse than the buttons being absent.
 *
 * ONE FONT SIZE DRIVES THE WHOLE CARD (`sizing.card`, in `cqw`), and every
 * dimension inside is in `em` or `%`, so it scales with the pitch as a single
 * object. `cqw` resolves against the PITCH, which declares `@container`.
 *
 * THE WHOLE CARD IS A LINK where identity resolved. That is the reason FPL was
 * bridged onto canonical players at all: an FPL row that opens our own player
 * page, with its shot map and percentile radar, is something no other FPL site
 * can offer. Where `slug` is null — the academy players Transfermarkt does not
 * carry, and any pick our nightly ingest has not seen — it renders as a plain
 * div. It is never hidden: a squad that silently drops a player the user
 * actually owns is worse than one showing a name without a link.
 *
 * ...EXCEPT IN `interaction="select"` MODE, where the click SELECTS instead.
 * See the `interaction` prop, and §0.2 of FPL_REPLACEMENT_SUGGESTIONS_PLAN.md
 * for why this is a mode rather than a change of destination.
 */

/* ── The flag ──
   WHAT IS FLAGGED IS DECIDED IN `fpl-squad-signals.ts`, not here. The deadline
   strip counts "N flagged in your XI" and the dossier suggests the first
   flagged player off the same `fplFlag`, so none of the three can disagree.

   IT TAKES THE WHOLE NAME BAR, AND A CHIP PRINTS THE CHANCE. A flag is the one
   thing on this pitch a manager has to act on. The chip says how bad: "75%",
   or "Out". Dark ink on both fills, which are the same in both themes: it
   clears 4.5:1 on the amber and the red, and white does not. */
const FLAG_FILL: Record<FplFlagLevel, string> = {
  doubt: "bg-result-draw text-greys-950",
  out: "bg-result-loss text-greys-950",
};

/** A return is a goal, an assist, a clean sheet: more than turning up. */
const RETURN = 5;
/** What FPL managers call a haul. */
const HAUL = 10;

/**
 * How loud a score is.
 *
 * THREE LEVELS, IN FPL'S OWN LIVERY. Every score used to sit on the same bright
 * green, so a 1 shouted as loudly as a 15 and the colour said nothing. Plain
 * under 5, green on purple from 5, purple on green from 10. Purple and green
 * appear nowhere else on the card, so a score is never mistaken for an easy
 * fixture beside it.
 *
 * ON WHAT HE SCORED, BEFORE THE ARMBAND. A captain's 3 prints as 6 and is still
 * a poor week.
 *
 * A SCORE THAT DOES NOT COUNT STAYS PLAIN. `multiplier` 0 is a benched player,
 * and it is 1 for all four of them under Bench Boost, when they do count.
 */
function scoreStyle(raw: number, counts: boolean): string {
  if (!counts) return "text-greys-950/70 dark:text-greys-50/75";
  if (raw >= HAUL) return "bg-epl-green text-epl-purple";
  if (raw >= RETURN) return "bg-epl-purple text-epl-green";
  return "text-greys-950 dark:text-greys-50";
}

/**
 * What he has scored, in the cell his opponent held until kick-off.
 *
 * PROVISIONAL BONUS IS INCLUDED AND FLAGGED. FPL leaves `bonus` at 0 until a
 * fixture settles, so a player on 61 BPS shows their 3 bonus here before the
 * FPL app does. That is a projection, so the cell takes an accent ring and the
 * title says so. See `services/live.ts` for the tie rules it follows.
 *
 * THE ARMBAND'S MULTIPLIER IS APPLIED — a captain shows what they contributed,
 * not what they scored. This matches the FPL app, and it makes the cards add up
 * to the squad total in the bar above.
 *
 * `multiplier`, NOT `isCaptain`, is what does the doubling, for two reasons a
 * literal `isCaptain ? 2 : 1` would get wrong: Triple Captain is 3, not 2, and
 * when a captain does not play FPL moves the armband to the vice while
 * `is_captain` still points at the original pick. Bench players carry
 * multiplier 0 and are floored at 1 — their points are real, they just are not
 * counted, and rendering a bench full of zeroes would say the wrong thing.
 */
function ScoreCell({ player }: { player: FplSquadPlayer }) {
  const live = player.live;
  const base = `flex-[1.15] text-stat-small font-bold ${sizing.score}`;

  // His match has started and FPL has sent no row for him (a player it created
  // after our nightly ingest). Not a zero, so it does not print one.
  if (!live) {
    return (
      <FplPlateCell
        title="No score from FPL yet"
        className={`${base} text-greys-950/60 dark:text-greys-50/60`}
      >
        —
      </FplPlateCell>
    );
  }

  const raw = live.points + live.provisionalBonus;
  // 2 for the captain, 3 under Triple Captain, 1 for everyone else.
  const factor = player.multiplier >= 2 ? player.multiplier : 1;
  const total = raw * factor;
  const projected = live.provisionalBonus > 0;

  const detail = live.breakdown
    .map((b) => `${b.identifier.replace(/_/g, " ")} ${b.points > 0 ? "+" : ""}${b.points}`)
    .join(", ");

  return (
    <FplPlateCell
      title={
        !live.played
          ? "Yet to play"
          : [
              `${total} point${total === 1 ? "" : "s"}`,
              factor > 1 ? `${raw} × ${factor} (armband)` : "",
              detail,
              projected
                ? `includes ${live.provisionalBonus} provisional bonus (${live.bps} BPS)`
                : "",
            ]
              .filter(Boolean)
              .join(" · ")
      }
      // The projected ring is INSET: the plate clips its overflow. It also has
      // to curve with the plate's corner, or the clip cuts a gap in it.
      className={`${base} ${scoreStyle(raw, player.multiplier > 0)} ${
        projected
          ? `ring-1 ring-inset ring-orange-500 ${sizing.projected}`
          : ""
      }`}
    >
      {total}
    </FplPlateCell>
  );
}

/** Three gameweeks fit on a plate at a readable size. */
const MAX_CELLS = 3;

/**
 * The fixtures still worth printing once his score is on the card.
 *
 * IN A DOUBLE GAMEWEEK HIS SECOND MATCH STAYS. The score replaces the match it
 * came from, not the whole week: with one of two played, the other is the most
 * useful thing on the card. The legs arrive in no particular order, so the one
 * that has started is found by its result, or failing that by its kick-off.
 */
function fixturesBesideScore(
  fixtures: FplPillFixture[],
  current: number,
): FplPillFixture[] {
  const legs = fixtures
    .filter((f) => f.eventId === current)
    .sort((a, b) => (a.kickoffTime ?? "9").localeCompare(b.kickoffTime ?? "9"));
  const unfinished = legs.filter((f) => !f.finished);
  const left =
    unfinished.length < legs.length ? unfinished : unfinished.slice(1);
  return [...left, ...fixtures.filter((f) => f.eventId !== current)];
}

/**
 * The plate's row: this gameweek, then the next two.
 *
 * THE FIRST CELL IS HIS OPPONENT UNTIL KICK-OFF AND HIS SCORE AFTER IT. So a
 * card is the same height all week, and "still to play" is said by naming who
 * he plays rather than by a dash. `hasKickedOff` is the gate, not
 * `live.played`: FPL sends a 0 for everyone from the moment a gameweek opens.
 */
function GameweekCells({
  player,
  showPoints,
}: {
  player: FplSquadPlayer;
  showPoints: boolean;
}) {
  // The run always opens on the gameweek being viewed; a club with no match in
  // it still gets a blank entry there. Empty means the club did not resolve.
  const current = player.fixtures[0]?.eventId ?? null;
  const scored = showPoints && player.hasKickedOff && current !== null;
  const fixtures = (
    scored ? fixturesBesideScore(player.fixtures, current) : player.fixtures
  ).slice(0, scored ? MAX_CELLS - 1 : MAX_CELLS);

  if (!scored && fixtures.length === 0) {
    // Holds the plate's height, so one unresolved player cannot make a row
    // ragged.
    return (
      <FplPlateCell
        title="No fixtures found for his club"
        className={`flex-1 text-stat-xs text-greys-950/60 dark:text-greys-50/60 ${sizing.cell}`}
      >
        —
      </FplPlateCell>
    );
  }

  return (
    <>
      {scored && <ScoreCell player={player} />}
      <FplPlateFixtures
        fixtures={fixtures}
        current={current}
        offset={scored ? 1 : 0}
      />
    </>
  );
}

/**
 * The other row: his price, then the next two gameweeks. The replacements
 * workspace asks for it, because there the question is what he costs and who he
 * plays next, not what he scored. The preview card laid over him prints the
 * same three cells.
 */
function PriceCells({ player }: { player: FplSquadPlayer }) {
  const current = player.fixtures[0]?.eventId ?? null;
  const next = player.fixtures
    .filter((f) => f.eventId !== current)
    .slice(0, 2);
  return (
    <>
      <FplPlateCell
        className={`flex-[1.6] text-stat-xs font-bold text-greys-950 dark:text-greys-50 ${sizing.cell}`}
      >
        {/* A pick we hold no row for has no price either. */}
        {player.isKnown ? `£${player.price.toFixed(1)}` : "—"}
      </FplPlateCell>
      <FplPlateFixtures fixtures={next} offset={1} />
    </>
  );
}

/**
 * CAPTAIN IN THE ACCENT, VICE IN GREY. The captain's score is doubled and the
 * vice's is not, so the two do not get the same badge.
 */
function armbandFor(
  player: FplSquadPlayer,
): { text: string; title: string; fill: string } | null {
  // multiplier, not is_captain — see `ScoreCell`.
  if (player.multiplier >= 3) {
    return { text: "3C", title: "Triple Captain", fill: "bg-orange-500" };
  }
  if (player.multiplier === 2) {
    return { text: "C", title: "Captain", fill: "bg-orange-500" };
  }
  if (player.isViceCaptain) {
    return { text: "V", title: "Vice-captain", fill: "bg-greys-200" };
  }
  return null;
}

export function FplPlayerCard({
  player,
  showPoints = false,
  interaction = "link",
  row = "gameweek",
}: {
  player: FplSquadPlayer;
  /**
   * Whether the gameweek has actually started. Threaded down rather than
   * derived per card: before the first kick-off every score is a true 0, and
   * fifteen zeroes on a pitch read as a loading failure rather than as a
   * gameweek that has not begun. One squad-level fact, one decision.
   */
  showPoints?: boolean;
  /**
   * What a click DOES. `"link"` opens the player's profile — the default, and
   * the reason FPL was bridged onto canonical players at all. `"select"` picks
   * him as the subject of the panel beside the pitch, and navigates nowhere.
   *
   * A MODE RATHER THAN A REWRITE. On `/fantasy/team` a click must select, but
   * the profile link is right everywhere else the card appears, and deleting
   * it because one page wants something different is how it gets "fixed" back
   * six months later.
   *
   * `"select"` RENDERS NO LINK OF ITS OWN. It renders the card bare, and
   * `FplCardSelect` — a client component — supplies the button and the dimming
   * from around it. That split is not stylistic: the selected id has to be read
   * in the browser rather than on the server, or the pitch re-suspends on every
   * click. The reasoning is written out in that file.
   */
  interaction?: "link" | "select";
  /** What the plate's row says: this gameweek, or his price and what's next. */
  row?: "gameweek" | "price";
}) {
  const flag = fplFlag(player);
  const armband = armbandFor(player);
  const fullName = player.player_name ?? player.web_name;

  const card = (
    <div className={`relative w-full ${sizing.card}`}>
      <FplPitchFigure
        fplCode={player.fpl_code}
        photoUrl={player.photo_url}
        positionShort={player.position_short}
        badgeUrl={player.badge_url}
        muted={!player.isStarter}
      >
        {armband && (
          <FplPitchChip
            side="left"
            title={armband.title}
            label={armband.title}
            className={armband.fill}
          >
            {armband.text}
          </FplPitchChip>
        )}
        {flag && (
          <FplPitchChip
            side="right"
            // FPL's own news string is the useful part ("Knock - 75% chance").
            title={player.news || flag.label}
            label={
              flag.text.endsWith("%")
                ? `${flag.label}, ${flag.text} chance of playing`
                : flag.label
            }
            className={FLAG_FILL[flag.level]}
          >
            {flag.text}
          </FplPitchChip>
        )}
      </FplPitchFigure>

      <FplPitchPlate
        name={player.web_name}
        nameClassName={flag ? FLAG_FILL[flag.level] : undefined}
        // Both states hang off the wrapper's `group`: the link below, or the
        // button in `FplCardSelect`, whose `aria-pressed` is the selection.
        className="transition-shadow duration-150 group-hover:ring-1 group-hover:ring-text-primary/40 group-aria-pressed:ring-2 group-aria-pressed:ring-orange-500 motion-reduce:transition-none"
      >
        {row === "price" ? (
          <PriceCells player={player} />
        ) : (
          <GameweekCells player={player} showPoints={showPoints} />
        )}
      </FplPitchPlate>
    </div>
  );

  // Bare. `FplCardSelect` wraps this with the button and its `group` class.
  if (interaction === "select") return card;

  if (!player.slug) {
    return (
      <div className="group block w-full" title={fullName}>
        {card}
      </div>
    );
  }

  return (
    <Link
      href={`/player/${player.slug}`}
      title={fullName}
      className="group block w-full cursor-pointer rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
    >
      {card}
    </Link>
  );
}
