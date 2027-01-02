import type { CSSProperties } from "react";
import { FPL_PITCH_RATIO } from "./fpl-pitch";

/**
 * The widths of the team page's columns, shared by the page
 * (`app/fantasy/team/page.tsx`) and its loading skeleton
 * (`skeletons/squad-skeleton.tsx`). One definition, because a skeleton whose
 * tracks are a few pixels out makes the pitch jump sideways when the squad
 * lands.
 */

/**
 * The left column's width at `xl`. It was a flat 220px, which left a transfer
 * row 26px for a name ("H…") while the rail beside it had 500 to spare. 264 is
 * where "Calvert-Lewin" and his price fit in half of it; 336 is where more room
 * stops buying anything.
 */
const ASIDE_W = "clamp(264px, 20.5vw, 336px)";

/**
 * The pitch's own width, as a CSS expression — used TWICE, and that is the
 * point.
 *
 * `(100dvh - 14rem) * FPL_PITCH_RATIO` is the aspect ratio worked backwards:
 * the ratio is W/H of the pitch box (400/468, imported from the pitch so the two
 * cannot drift), so this is the width at which the whole thing — grass plus
 * bench band — fits the viewport without scrolling.
 *
 * 580px IS THE FLOOR AND IT IS ABOUT TYPE SIZE. The cards' type is `2.15cqw`
 * (`pitch-type.module.css`), and 580 is where that keeps names, scores and
 * fixture codes all at 12px or more without a clamp doing the work.
 *
 * ABOVE THE FLOOR IT GROWS WITH THE SCREEN, via the height-fitted term. That is
 * ~578px on a 900px-tall laptop, so the whole pitch just fits there at the
 * floor, and it grows on anything taller. Two caps hold it back:
 *
 *   720px            protects the PLAYER RAIL: this column is subtracted from
 *                    the page before the rail beside it gets anything.
 *   100vw − aside    keeps the three `xl` columns inside the page. The 470px
 *     − 470px        is the rail's floor (320), two gaps (48), the page
 *                    padding (64), ~17px for a classic scrollbar and some
 *                    slack. Without it a 1280×900 screen asked for more than
 *                    it had and ran off the right edge. At `lg` the floor wins
 *                    anyway.
 *
 * The floor is applied LAST, so neither cap can take the type under 12px.
 *
 * THE GRID TRACK USES THE SAME EXPRESSION, so the column is exactly as wide as
 * the pitch inside it and the dossier absorbs everything else. Giving the
 * pitch a fraction of the page instead — it had two fifths — hands it a track
 * it cannot fill, because its width is decided by HEIGHT: on a 1080p screen
 * the pitch wants ~440px and was sitting centred in a ~685px track with 120px
 * of dead space either side, which is exactly the gap visible beside it in the
 * screenshot. If you change this, change it in one place; the two must agree
 * or the dead space comes back.
 *
 * THE SPACES AROUND THE MINUS ARE MANDATORY AND ARE NOT A STYLE CHOICE. CSS
 * `calc()` requires whitespace around `+` and `-`; `calc((100dvh-14rem)*...)`
 * is invalid and the browser drops it. That exact string appears in Tailwind
 * arbitrary values all over this repo and works there ONLY because Tailwind
 * parses and re-emits the arithmetic itself — `calc((100dvh-13rem)*2/3)` ships
 * as `66.6667dvh - 8.66667rem`. This is a plain inline style, so nothing
 * normalises it and it has to be written correctly by hand.
 *
 * When it was written the compact way, `var(--fpl-pitch-w)` resolved to
 * nonsense, which made `grid-template-columns` invalid at computed-value time.
 * That does NOT fall back to the `grid-cols-1` rule underneath — it falls back
 * to the property's initial value, `none` — so the whole page silently
 * collapsed into one implicit column with the pitch full width and the panels
 * stacked below it.
 */
const PITCH_W = `max(580px, min(720px, calc(100vw - 470px - ${ASIDE_W}), calc((100dvh - 14rem) * ${FPL_PITCH_RATIO.toFixed(4)})))`;

/** Both track widths, for the real grid and for its skeleton. */
export const GRID_TRACKS = {
  "--fpl-pitch-w": PITCH_W,
  "--fpl-aside-w": ASIDE_W,
} as CSSProperties;

/**
 * Below `lg` the tracks stack and the pitch is capped and centred like any
 * other block. From `lg` up its track is already exactly `PITCH_W`, so the cap
 * is removed and it simply fills — `mx-0` because centring inside a track that
 * fits it precisely is a no-op that only confuses the next reader.
 */
export const PITCH_WIDTH = "mx-auto w-full max-w-[560px] lg:mx-0 lg:max-w-none";

/**
 * The side column FILLS its track. There is no cap any more.
 *
 * IT WAS CAPPED AT 560 FOR A GOOD REASON THAT NO LONGER HOLDS. Every row in
 * every panel used to be a label hard left and a number hard right, and at
 * 900px wide "Your score" and "78" are most of a foot apart with nothing
 * pairing them. So the column was capped and centred, which is what left the
 * gap between the dossier's right edge and the manager bar's.
 *
 * Both panels are grids now, and every grid in them is driven by a CONTAINER
 * query rather than the viewport — so width buys COLUMNS, not leader lines.
 * The dossier goes two, three, then five across; the gameweek panel goes two
 * then three. Wider is now strictly shorter, which is the whole reason to fill
 * the track.
 *
 * If a panel is ever added here that is still a plain list of label/number
 * rows, it needs the same treatment before it goes in — not a cap put back on
 * this column, which would re-introduce the dead space for everyone.
 */
export const PANEL_WIDTH = "w-full min-w-0";
