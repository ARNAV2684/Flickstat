import Link from "next/link";
import type { CSSProperties } from "react";
import type { FplSquadPlayer } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { FplFixturePill } from "./fpl-fixture-pill";
import { FplPlayerPhoto } from "./fpl-player-photo";
import { fplFlag, type FplFlagLevel } from "./fpl-squad-signals";

/**
 * One player on the pitch: club-colour wash, photo, name, fixture strip.
 *
 * NO TRANSFER OR REMOVE CONTROLS, deliberately. FPL's own card carries a swap
 * arrow and a cross; ours cannot, because this view is a read-only mirror of a
 * team held on FPL's servers and we have no authenticated write path to it.
 * Rendering controls that cannot act would be a lie about what the page does —
 * worse than the buttons being absent.
 *
 * ONE FONT SIZE DRIVES THE WHOLE CARD. The root sets a `cqw`-based font-size
 * and every dimension inside is in `em`, so the card scales as a single object
 * with the pitch. That matters because the pitch is capped by viewport height
 * on this page, so its width swings between roughly 370px and 560px across
 * screens — a card fixed in px would be cramped at one end and stranded at the
 * other. `cqw` resolves against the PITCH (it declares `@container`), not the
 * viewport, so the card tracks the thing it sits on. The `clamp()` puts a floor
 * and a ceiling on it so text never falls below legibility or grows comic.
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
 * `/fantasy/team` uses that mode so a click picks the player whose replacements
 * the table below lists, and the profile link moves to that table's header. See
 * the `interaction` prop, and §0.2 of FPL_REPLACEMENT_SUGGESTIONS_PLAN.md for
 * why this is a mode rather than a change of destination.
 */

/* ── The club-colour wash ──
   Fifteen cards on one pitch is the first place on this site where club colour
   does real work: it is what lets you find your Arsenal defender without
   reading four names. The gradient is strongest at the top, behind the head,
   and gone before the fixture strip — which is not only taste. The strip's own
   difficulty washes are red/amber/green and carry meaning; a club colour still
   running underneath them would shift those hues and break the one thing on
   the card that must stay readable at a glance.

   CORRECTED THROUGH lightenIfVisible(), NOT USED RAW. Four PL clubs ship
   `#FFFFFF` as their primary (Fulham, Leeds, Newcastle, Spurs) and Coventry is
   `#77bbff`: raw, those are a glare in dark mode and invisible in light. That
   helper clamps luminance into a band that survives both themes while keeping
   hue and saturation, so Spurs reads as a dimmed white and Arsenal is still
   Arsenal red. It costs Man City's sky blue some brightness — its ceiling is
   set for text contrast and a wash could afford more — and that is accepted
   rather than fixed here, because a second luminance policy on the same site
   is worse than one slightly conservative colour.

   ALPHA VARIES BY THEME, THE COLOUR DOES NOT. The card sits on a near-white
   surface in light mode and a near-black one in dark, and the same alpha does
   not read the same on both — the dark card needs more to register at all.
   Same technique as the pitch's `--fpl-bench`. */
export const CLUB_WASH =
  "[--fpl-club-a1:0.42] [--fpl-club-a2:0.15] dark:[--fpl-club-a1:0.60] dark:[--fpl-club-a2:0.22]";

/** `#RRGGBB` → `"239 1 7"`, for `rgb(var(--x) / <alpha>)`. Null-safe. */
export function rgbTriple(hex: string | null): string | null {
  if (!hex) return null;
  const h = hex.replace(/^#/, "");
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).join(" ");
}

/* ── The flag badge ──
   WHAT IS FLAGGED IS DECIDED IN `fpl-squad-signals.ts`, not here. The deadline
   strip counts "N flagged in your XI" and the dossier suggests the first
   flagged player off the same `fplFlag`; this badge used to keep its own list
   (any status but `a`), which missed the player who is `a` with a 75% chance —
   so the strip could count a player whose card showed nothing.

   IT PRINTS THE CHANCE, NOT JUST A COLOUR. A dot said "something is wrong";
   "75%" says how wrong, which is the thing a manager decides on. "Out" when FPL
   gives a 0% chance or no chance at all.

   FIXED PIXELS, LIKE THE ARMBAND, for the same reason: a badge sized off the
   card's `cqw` root would fall below 12px at the pitch's floor. Dark ink on
   both fills — they are theme-invariant, so the text on them has to be too,
   and near-black clears 4.5:1 on the amber and the red where white does not. */
const FLAG_FILL: Record<FplFlagLevel, string> = {
  doubt: "bg-result-draw",
  out: "bg-result-loss",
};

const FLAG_CLASS =
  "absolute right-[0.35em] top-[0.35em] z-10 inline-flex h-5 items-center rounded-full px-1.5 font-mono text-[12px] font-black leading-none tabular-nums text-greys-950 ring-1 ring-bg-card";

/**
 * What this player has scored, as a full-width band between the name and the
 * fixture strip.
 *
 * A BAND AGAIN, NOT A BADGE (November 2026). For a while the score sat as a
 * small badge on the photo's bottom-right corner, after the 10:11 pitch in
 * `docs/design/fantasy-sharp-mock.html`. It was moved back to a band on
 * request: a corner badge competed with the photo and read as decoration, and
 * the score is the number a manager scans the pitch for. The reasoning below
 * was written for the band and applies to it as-is.
 *
 * IN FPL'S OWN LIVERY — `--color-epl-green` under `--color-epl-purple`. This is
 * the only place on the card that uses those two, and that exclusivity is the
 * point: the strip directly below it is a red/amber/green difficulty wash, and
 * a points readout has to be distinguishable from a fixture code at a glance,
 * on a card that can be 80px wide. Green-and-purple is the pairing every FPL
 * manager already reads as "score", so it does that work without a label —
 * which matters, because a "PTS" caption at this scale would land near 5px and
 * break the house floor on legible text. The tooltip carries the word instead.
 *
 * Both tokens are fixed rather than theme-resolved (see the note in
 * `globals.css`), so the band looks identical in light and dark. That is the
 * same reasoning as the armband's hardcoded ink: a theme-invariant background
 * needs theme-invariant text on it. Purple on this green is 13:1.
 *
 * A FULL-WIDTH RECTANGLE, NOT A CENTRED CAPSULE. An inset pill was the earlier
 * version and it sat in its own padded row, which cost vertical space twice —
 * once for the pill and once for the gap holding it off the card edges. Edge to
 * edge, the same number reads larger at the same font size, the card gains back
 * a few pixels of photo, and the score now matches the fixture strip's own
 * full-bleed geometry instead of floating above it in a different idiom.
 *
 * ABOVE THE FIXTURE STRIP, NOT BELOW IT. The card reads top-down as identity
 * then state — photo, name, score, what is coming next — so the number a
 * manager is scanning for sits directly under the name rather than beneath a
 * row of opponents. Two full-width bands now stack, which is exactly why the
 * colours have to stay far apart: the strip's `result-win` wash for an easy
 * fixture is a muted green, and only the brand green's saturation keeps the
 * two from reading as one block.
 *
 * TWO STATES, AND THE SECOND ONE IS A DASH RATHER THAN A ZERO. "0" was two
 * facts wearing one face: a player who came on and did nothing, and a player
 * whose match is on Monday. `hasKickedOff` separates them, and the pending one
 * shows an em dash on a neutral grey band — not a faded green "0", which would
 * put the ambiguity straight back and merely whisper it.
 *
 * IT IS A BAND AND NOT AN ABSENCE, WHICH IS THE WHOLE REASON IT EXISTS. The
 * first version of this simply rendered nothing while a player waited. That is
 * honest and it looks broken: mid-gameweek, some fixtures have kicked off and
 * some have not, so a pitch row ends up with cards of two different heights and
 * reads as a layout bug rather than as a gameweek in progress. The dash holds
 * the space open. Before the first kick-off of the week nothing is rendered at
 * all — `showPoints` is false squad-wide there, so all fifteen are short
 * together and the pitch stays even.
 *
 * What the uniform treatment drops is the finer split between an unused sub on
 * a real 0 and a starter on a real 0, both of whose matches are under way; the
 * tooltip still says which.
 *
 * PROVISIONAL BONUS IS INCLUDED AND FLAGGED. FPL leaves `bonus` at 0 until a
 * fixture settles, so a player on 61 BPS shows their 3 bonus here before the
 * FPL app does. That is the point of a live view — but it is a projection, so
 * the band takes an accent ring and the title says so. See `services/live.ts`
 * for the tie rules it follows.
 *
 * THE ARMBAND'S MULTIPLIER IS APPLIED — a captain shows what they contributed,
 * not what they scored. This matches the FPL app, which doubles the number on
 * the captain's own card, and it makes the fifteen bands add up to the squad
 * total in the bar above instead of falling short by the captain's score.
 *
 * `multiplier`, NOT `isCaptain`, is what does the doubling, for two reasons a
 * literal `isCaptain ? 2 : 1` would get wrong: Triple Captain is 3, not 2, and
 * when a captain does not play FPL moves the armband to the vice while
 * `is_captain` still points at the original pick. Bench players carry
 * multiplier 0 and are floored at 1 — their points are real, they just are not
 * counted, and rendering a bench full of zeroes would say the wrong thing.
 */
/* ── The band's geometry ──
   SHARED BY BOTH STATES, so a scored card and a pending one are the same height
   and a pitch row never goes ragged mid-gameweek. Edge to edge, matching the
   fixture strip's full-bleed geometry directly below it. The TEXT is fixed
   pixels, like the armband and the flag, for their reason: sized off the
   card's `cqw` root it would fall under the house 12px floor on a small pitch.
   A band has the card's whole width to sit in, so unlike the old corner badge
   it never has to shrink below that.

   THE PITCH IS SIZED AROUND THIS BAND. `fpl-pitch.tsx` (PITCH_H, BAND_H) and
   `fpl-squad-layout.tsx` (ROW_DEPTH) leave room for it, so a taller band needs
   those changed too. On a narrow pitch (a phone's) the fixed 12px is already a
   bigger share of the card, so the padding halves there to keep the card
   inside its row gap. */
const BAND_BASE =
  "flex w-full items-center justify-center py-[0.3em] @max-[470px]:py-[0.15em] font-mono text-[12px] font-black leading-none tabular-nums";

function PointsBand({ player }: { player: FplSquadPlayer }) {
  const live = player.live;

  // TWO DIFFERENT PENDINGS, ONE APPEARANCE. Either this player's match has not
  // kicked off, or FPL has no live row for the pick at all (a transfer it has
  // only just created, which our nightly ingest has not seen — see
  // `placeholderFor`). Both mean the same thing to a reader: there is no score
  // to show yet. They keep separate tooltips because they are not the same
  // fact, and "no score from FPL" is worth being able to tell apart from
  // "he plays on Monday" when something looks wrong.
  if (!live || !player.hasKickedOff) {
    return (
      <span
        title={live ? "Match hasn't kicked off" : "No score from FPL yet"}
        className={`${BAND_BASE} bg-text-primary/[0.06] text-text-primary/45`}
      >
        {/* The em dash matches `fpl-fixture-pill`'s blank-gameweek cell — one
            "nothing here" glyph on one card. The tooltip carries which. */}
        —
      </span>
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
    <span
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
      // The projected ring is INSET: the card clips its overflow, so an outer
      // ring on a full-bleed band would be cut off at both edges.
      className={`${BAND_BASE} bg-epl-green text-epl-purple ${
        projected ? "ring-1 ring-inset ring-orange-500" : ""
      }`}
    >
      {total}
    </span>
  );
}

function armbandFor(player: FplSquadPlayer): { text: string; title: string } | null {
  // multiplier, not is_captain: under Triple Captain it is 3, and when a
  // captain does not play FPL moves the armband to the vice while `is_captain`
  // still points at the original pick. The multiplier is what actually scored.
  if (player.multiplier >= 3) return { text: "3C", title: "Triple Captain" };
  if (player.multiplier === 2) return { text: "C", title: "Captain" };
  if (player.isViceCaptain) return { text: "V", title: "Vice-captain" };
  return null;
}

/* ── The armband badge ──
   THE ONE FIXED-PIXEL THING ON THIS CARD, and it is deliberate rather than an
   oversight. Everything else is sized in `em` off the card's `cqw` root so it
   scales with the pitch; this is a flat 24px circle with 12px text, so it holds
   the same physical size whether the pitch is at its 420px floor or its 560px
   cap. Worth knowing what that costs: at the floor a card is ~80px wide, so the
   badge takes about 30% of it and reads as prominent. That is the trade — a
   legible, consistently-sized armband over one that scales politely.

   DARK TEXT ON THE ORANGE, NOT WHITE. `--color-accent` (#FF4F38) is
   theme-invariant, so the text on it has to be too — `text-bg-primary` would
   flip to near-white in light mode. White on this orange is 3.3:1, under the
   4.5:1 floor for 12px text; the fixed near-black is 6.4:1 in both themes. */
const ARMBAND_CLASS =
  "absolute left-[0.35em] top-[0.35em] z-10 flex h-5 w-5 items-center justify-center rounded-full bg-orange-500 font-mono text-[12px] font-black leading-none tracking-tight text-[#1A1819]";

export function FplPlayerCard({
  player,
  showPoints = false,
  interaction = "link",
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
   * him as the subject of the replacement table below the pitch, and navigates
   * nowhere.
   *
   * A MODE RATHER THAN A REWRITE. On `/fantasy/team` a click must select, but
   * the profile link is right everywhere else the card appears, and deleting
   * it because one page wants something different is how it gets "fixed" back
   * six months later. The profile route is not lost on that page either — it
   * moves into the selected player's header, where it is a deliberate act
   * rather than something you trigger by trying to select someone.
   *
   * `"select"` RENDERS NO LINK OF ITS OWN. It renders the card bare, and
   * `FplCardSelect` — a client component — supplies the link, the ring and the
   * dimming from around it. That split is not stylistic: the selected id has
   * to be read in the browser rather than on the server, or the pitch
   * re-suspends on every click. The reasoning is written out in that file.
   */
  interaction?: "link" | "select";
}) {
  const flag = fplFlag(player);
  const armband = armbandFor(player);
  const fullName = player.player_name ?? player.web_name;
  const club = rgbTriple(player.team_colour && lightenIfVisible(player.team_colour));

  const card = (
    <div
      // The one size everything else is derived from.
      // From a 570px pitch up (the desktop team page) the floor is the house
      // 12px: `1.9cqw` was 10.45px at the old 550px pitch. Below 570 the pitch
      // is a phone's or a thumbnail's and keeps scaling down with it.
      className={`relative w-full overflow-hidden rounded-[0.55em] border border-text-primary/[0.07] bg-bg-card/80 dark:bg-greys-800/80 text-[clamp(7px,1.9cqw,12.5px)] @min-[570px]:text-[clamp(12px,2.1cqw,14px)] shadow-sm transition-colors group-hover:border-text-primary/25 ${club ? CLUB_WASH : ""}`}
      style={club ? ({ "--fpl-club": club } as CSSProperties) : undefined}
    >
      {club && (
        // Behind everything, so the photo's cut-out background is club colour.
        // Transparent by 82% of the card — see the note on CLUB_WASH.
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            background:
              "linear-gradient(to bottom, rgb(var(--fpl-club) / var(--fpl-club-a1)) 0%, rgb(var(--fpl-club) / var(--fpl-club-a2)) 48%, transparent 82%)",
          }}
        />
      )}

      {/* Positioned, so it paints above the absolutely-positioned wash. */}
      <div className="relative z-10">
        <div
          // The grey only appears where there is no club colour to sit on —
          // over the wash it would mute the very thing it is there to show.
          className={`relative flex aspect-[16/9.4] w-full items-end justify-center overflow-hidden @max-[470px]:aspect-[16/11] ${
            club ? "" : "bg-text-primary/[0.05]"
          }`}
        >
          {/* Our headshot first, FPL's cut-out behind it, the position code
              last. The two sources have complementary gaps — see
              fpl-player-photo.tsx. */}
          <FplPlayerPhoto
            fplCode={player.fpl_code}
            ourPhotoUrl={player.photo_url}
            positionShort={player.position_short}
          />

          {armband && (
            <span
              title={armband.title}
              aria-label={armband.title}
              className={ARMBAND_CLASS}
            >
              {armband.text}
            </span>
          )}

          {flag && (
            // The title carries FPL's own news string, which is the actually
            // useful part ("Knock - 75% chance").
            <span
              title={player.news || flag.label}
              aria-label={
                flag.text.endsWith("%")
                  ? `${flag.label}, ${flag.text} chance of playing`
                  : flag.label
              }
              className={`${FLAG_CLASS} ${FLAG_FILL[flag.level]}`}
            >
              {flag.text}
            </span>
          )}

        </div>

        <div className="truncate px-[0.4em] py-[0.45em] text-center font-semibold leading-none text-text-primary/85">
          {player.web_name}
        </div>

        {showPoints && <PointsBand player={player} />}

        <FplFixturePill fixtures={player.fixtures} />
      </div>
    </div>
  );

  // Bare. `FplCardSelect` wraps this with the link and the selection styling —
  // the `group` class it carries is what the card's hover states hang off.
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
      className="group block w-full cursor-pointer rounded-[0.55em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
    >
      {card}
    </Link>
  );
}
