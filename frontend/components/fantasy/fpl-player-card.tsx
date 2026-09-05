import Link from "next/link";
import type { CSSProperties } from "react";
import type { FplSquadPlayer } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { FplFixturePill } from "./fpl-fixture-pill";
import { FplPlayerPhoto } from "./fpl-player-photo";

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
const CLUB_WASH =
  "[--fpl-club-a1:0.42] [--fpl-club-a2:0.15] dark:[--fpl-club-a1:0.60] dark:[--fpl-club-a2:0.22]";

/** `#RRGGBB` → `"239 1 7"`, for `rgb(var(--x) / <alpha>)`. Null-safe. */
function rgbTriple(hex: string | null): string | null {
  if (!hex) return null;
  const h = hex.replace(/^#/, "");
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).join(" ");
}

/** `a` (available) is the only status worth saying nothing about. */
const STATUS_DOT: Record<string, { className: string; label: string }> = {
  d: { className: "bg-result-draw", label: "Doubtful" },
  i: { className: "bg-result-loss", label: "Injured" },
  s: { className: "bg-result-loss", label: "Suspended" },
  u: { className: "bg-text-primary/40", label: "Unavailable" },
};

/**
 * What this player has scored, bottom-right of the photo.
 *
 * MIRRORS THE ARMBAND'S CORNER rather than taking a row of its own. The card is
 * three stacked bands — photo, name, fixtures — and adding a fourth for one
 * number would push the photo down at every size. The photo's own corners are
 * already the card's overflow space, which is why the armband and the status
 * dot live there.
 *
 * DIMMED WHEN THE PLAYER HAS NOT PLAYED, because "0" is otherwise two different
 * facts wearing the same face: a player who came on and did nothing, and a
 * player whose match kicks off on Monday. Both are honest zeroes and only one
 * is final, so the weight of the chip carries which.
 *
 * PROVISIONAL BONUS IS INCLUDED AND FLAGGED. FPL leaves `bonus` at 0 until a
 * fixture settles, so a player on 61 BPS shows their 3 bonus here before the
 * FPL app does. That is the point of a live view — but it is a projection, so
 * the chip takes an accent ring and the title says so. See `services/live.ts`
 * for the tie rules it follows.
 *
 * NOT MULTIPLIED BY THE CAPTAIN'S ARMBAND. This is what the player scored; the
 * doubling belongs to the squad total, and a captain showing 24 next to a `C`
 * would double-count it to anyone reading the pitch as a list of scores.
 */
function PointsChip({ player }: { player: FplSquadPlayer }) {
  const live = player.live;
  if (!live) return null;

  const total = live.points + live.provisionalBonus;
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
              detail,
              projected
                ? `includes ${live.provisionalBonus} provisional bonus (${live.bps} BPS)`
                : "",
            ]
              .filter(Boolean)
              .join(" · ")
      }
      className={`absolute bottom-[0.35em] right-[0.35em] z-10 flex h-[1.5em] min-w-[1.5em] items-center justify-center rounded-[0.35em] px-[0.3em] font-mono text-[0.8em] font-black leading-none tabular-nums ${
        live.played
          ? "bg-bg-primary/85 text-text-primary"
          : "bg-bg-primary/60 text-text-primary/40"
      } ${projected ? "ring-1 ring-accent/70" : ""}`}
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

export function FplPlayerCard({
  player,
  showPoints = false,
}: {
  player: FplSquadPlayer;
  /**
   * Whether the gameweek has actually started. Threaded down rather than
   * derived per card: before the first kick-off every score is a true 0, and
   * fifteen zeroes on a pitch read as a loading failure rather than as a
   * gameweek that has not begun. One squad-level fact, one decision.
   */
  showPoints?: boolean;
}) {
  const status = STATUS_DOT[player.status];
  const armband = armbandFor(player);
  const fullName = player.player_name ?? player.web_name;
  const club = rgbTriple(player.team_colour && lightenIfVisible(player.team_colour));

  const card = (
    <div
      // The one size everything else is derived from.
      className={`relative w-full overflow-hidden rounded-[0.55em] border border-text-primary/[0.07] bg-bg-card/80 text-[clamp(7px,1.9cqw,12.5px)] shadow-sm transition-colors group-hover:border-text-primary/25 ${club ? CLUB_WASH : ""}`}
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
          className={`relative flex aspect-5/4 w-full items-end justify-center overflow-hidden ${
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
              className="absolute left-[0.35em] top-[0.35em] z-10 flex h-[1.5em] min-w-[1.5em] items-center justify-center rounded-full bg-text-primary px-[0.3em] font-mono text-[0.75em] font-black leading-none text-bg-primary"
            >
              {armband.text}
            </span>
          )}

          {status && (
            // Colour is not the only signal — the title carries FPL's own news
            // string, which is the actually useful part ("Knock - 75% chance").
            <span
              title={player.news || status.label}
              aria-label={status.label}
              className={`absolute right-[0.35em] top-[0.35em] z-10 h-[0.65em] w-[0.65em] rounded-full ring-1 ring-bg-card ${status.className}`}
            />
          )}

          {showPoints && <PointsChip player={player} />}
        </div>

        <div className="truncate px-[0.4em] py-[0.45em] text-center font-semibold leading-none text-text-primary/85">
          {player.web_name}
        </div>

        <FplFixturePill fixtures={player.fixtures} />
      </div>
    </div>
  );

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
      className="group block w-full cursor-pointer rounded-[0.55em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {card}
    </Link>
  );
}
