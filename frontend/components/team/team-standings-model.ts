import type { FormTableRow, StandingsRow } from "@/types/team";
import { displayTeamName } from "@/lib/utils/team-name";

/**
 * STANDINGS — derived data.
 *
 * Same split as the fixtures tab: the arithmetic lives here so it can be read
 * without wading through markup, and because it is the part most likely to be
 * wrong.
 */

export type TableView = "full" | "form" | "near";
export type FormLetter = "W" | "D" | "L";
export type Zone = "ucl" | "uclEps" | "uel" | "uecl" | "relegation";

export interface TableRow {
  id: string;
  position: number;
  name: string;
  href: string;
  badge: string | null;
  colour: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  /** Oldest to newest, which is the direction the card labels it. */
  form: FormLetter[];
  /** Points from those last five. Null when we have no form for the club. */
  formPoints: number | null;
  zone: Zone | null;
  isFocus: boolean;
}

/**
 * EUROPEAN PLACES, AS THE TWO LEAGUES WE CARRY ACTUALLY HAD THEM.
 *
 * Checked rather than assumed, because the textbook 4/1/1 is not what either
 * league got. For 2026/27 the Premier League and LaLiga each had FIVE
 * Champions League places: four by position, plus one through UEFA's European
 * Performance Spot, which went to Liverpool and to Real Betis. Sixth place
 * took a Europa League berth (beside the FA Cup and Copa del Rey winners) and
 * seventh the Conference League.
 *
 * THE FIFTH PLACE IS NOT A STANDING FACT. The performance spots go to the two
 * associations whose clubs do best in Europe THAT season, and they are not
 * awarded until May. England and Spain both took one for 2026/27; as this
 * season stands England leads and Spain is third, behind Germany. So fifth
 * gets its own band, drawn in the same blue at lower strength, and the card
 * footnotes what it depends on. A table that promised fifth place a Champions
 * League spot would be stating something nobody knows yet.
 *
 * Relegation is the one band we can state plainly: the bottom three of
 * whatever size the table actually is, rather than a hardcoded 18th.
 *
 * Cup winners are deliberately absent. They can claim a European place from
 * outside the top seven, and the table has no idea who they are.
 */
const UCL_PLACES = 4;
const RELEGATED = 3;

export function zoneFor(position: number, total: number): Zone | null {
  if (position <= UCL_PLACES) return "ucl";
  if (position === 5) return "uclEps";
  if (position === 6) return "uel";
  if (position === 7) return "uecl";
  if (total >= 10 && position > total - RELEGATED) return "relegation";
  return null;
}

/**
 * Which band a row belongs to FOR SPACING, which is coarser than its zone.
 *
 * The design breathes between Champions League and the rest of Europe, and
 * again before mid-table, but not between the Europa and Conference rows: a
 * gap around every single-row zone turns the table into a stack of slivers.
 */
type Band = "ucl" | "europe" | "mid" | "relegation";

function bandOf(position: number, total: number): Band {
  const zone = zoneFor(position, total);
  if (zone === "ucl" || zone === "uclEps") return "ucl";
  if (zone === "uel" || zone === "uecl") return "europe";
  if (zone === "relegation") return "relegation";
  return "mid";
}

/** A hairline gap above the row, where one band ends and the next begins. */
export function startsBand(position: number, total: number): boolean {
  if (position === 1) return false;
  return bandOf(position, total) !== bandOf(position - 1, total);
}

const LETTERS = new Set(["W", "D", "L"]);

/**
 * Join the table to the form guide.
 *
 * FORM COMES BACK MOST RECENT FIRST (get_team_form_table orders by rn ASC) and
 * the card reads it oldest to newest, so it is reversed exactly once, here.
 * Joined on lens_team_id rather than name: both RPCs carry the id, and the
 * provider names differ between them often enough to matter.
 *
 * A club with no form row keeps its table row. Early in a season, or for a
 * promoted side with nothing scraped yet, a missing strip is the truth.
 */
export function buildTable(
  standings: StandingsRow[],
  formTable: FormTableRow[],
  focusTeamId: string,
): TableRow[] {
  const forms = new Map(formTable.map((f) => [f.lens_team_id, f]));
  const sorted = [...standings].sort((a, b) => a.position - b.position);
  const total = sorted.length;

  return sorted.map((row) => {
    const f = forms.get(row.lens_team_id);
    const letters = [...(f?.form ?? "")]
      .filter((c): c is FormLetter => LETTERS.has(c))
      .reverse();

    return {
      id: row.lens_team_id,
      position: row.position,
      name: displayTeamName(row.team_name),
      href: `/team/${row.normalized_name.replace(/ /g, "-")}`,
      badge: row.badge_url,
      colour: row.colour_primary,
      played: row.played,
      won: row.won,
      drawn: row.drawn,
      lost: row.lost,
      gf: row.gf,
      ga: row.ga,
      gd: row.gd,
      points: row.points,
      form: letters,
      formPoints: f ? f.form_points : null,
      zone: zoneFor(row.position, total),
      isFocus: row.lens_team_id === focusTeamId,
    } satisfies TableRow;
  });
}

/** The "Around <team>" view: the focus club plus three either side. */
export function nearSlice(rows: TableRow[], focusId: string, radius = 3): TableRow[] {
  const i = rows.findIndex((r) => r.id === focusId);
  if (i === -1) return rows;
  return rows.slice(Math.max(0, i - radius), i + radius + 1);
}

/**
 * How far into the season the table is.
 *
 * "After gameweek 7" is only true when every club has played seven. With a
 * postponement they have not, and the honest label is the range. Not a detail
 * worth inventing a round number over.
 */
export function progressLabel(rows: TableRow[]): string | null {
  if (rows.length === 0) return null;
  const counts = rows.map((r) => r.played);
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  if (max === 0) return "Before a ball is kicked";
  if (min === max) return `After gameweek ${max}`;
  return `${min} to ${max} games played`;
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export interface Tile {
  label: string;
  value: string;
  /** True for the focus club's own leading number, which is accented. */
  accent?: boolean;
}

/**
 * The three numbers a row opens to.
 *
 * Tile one is relative to the club whose page this is, which is the whole
 * point of opening a row on a team page rather than on a league table: "six
 * points behind Barcelona" is the question being asked. When the focus club is
 * itself top, its own tile becomes the lead it holds over second.
 */
export function expansionTiles(
  row: TableRow,
  rows: TableRow[],
  focusName: string,
): Tile[] {
  const tiles: Tile[] = [];
  const focus = rows.find((r) => r.isFocus);

  if (row.isFocus) {
    if (rows.length > 1 && row.position === 1) {
      tiles.push({
        label: "Lead",
        value: `${signed(row.points - rows[1].points)} pts`,
        accent: true,
      });
    } else {
      const leader = rows[0];
      tiles.push({
        label: `Gap to ${leader.name}`,
        value: `${signed(row.points - leader.points)} pts`,
        accent: true,
      });
    }
  } else if (focus) {
    tiles.push({
      label: `Gap to ${focusName}`,
      value: `${signed(row.points - focus.points)} pts`,
    });
  }

  tiles.push({
    label: "Goals / game",
    value: row.played > 0 ? (row.gf / row.played).toFixed(1) : "–",
  });

  if (row.formPoints !== null && row.form.length > 0) {
    tiles.push({
      label: "Form pts",
      value: `${row.formPoints}/${row.form.length * 3}`,
    });
  }

  return tiles;
}
