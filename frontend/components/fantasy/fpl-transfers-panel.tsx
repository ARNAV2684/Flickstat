import Link from "next/link";
import type {
  FplSquad,
  FplTransferMove,
  FplTransferSide,
} from "@/lib/queries/fpl-team";
import { FplChipBadge } from "./fpl-chip-rail";
import { FplShowMore } from "./fpl-show-more";

/**
 * What changed in the squad this gameweek, and what it cost.
 *
 * TWO LAYOUTS, BECAUSE THERE ARE TWO KINDS OF WEEK.
 *
 *   an ordinary week   a few swaps. Each is one row, who left beside who came
 *                      in, so a move reads across.
 *   a Wildcard or      ten to fifteen swaps. FPL still records them in pairs,
 *   Free Hit           but the pairs mean nothing: nobody sold one particular
 *                      defender "for" another. So it is two lists, Out and In,
 *                      dearest first, one line per player.
 *
 * It used to be one list of two-line pairs for both, which made a Wildcard
 * about 1,100px tall: longer than the pitch beside it.
 *
 * BOTH ARE SHORT UNTIL ASKED. Past a handful, the rest wait behind "Show all".
 *
 * A CHIP WEEK LISTS WHO CHANGED, NOT EVERY CLICK. A manager on a Wildcard buys
 * and sells the same player while making up their mind, and FPL records each
 * step. `squadChanges` cancels those out, so somebody bought on Tuesday and
 * sold on Thursday is in neither list. When the two counts differ, the line
 * under the heading gives both.
 *
 * ONLY ANSWERABLE BECAUSE OF A SECOND ENDPOINT. A gameweek's `picks` say who is
 * in the squad; they say nothing about who left to make room. The identities
 * come from `entry/{id}/transfers/`, fetched once for the whole season and
 * filtered by event, so switching gameweeks costs no extra request.
 *
 * THE HIT ALWAYS CARRIES A WORD, NEVER A BARE −4. Other red minus numbers on
 * this page mean "below average" and "rank drop".
 *
 * THE COST COMES FROM FPL, NOT FROM COUNTING. It would be easy to derive the
 * hit as `(transfers - freeTransfers) * 4` and it would be wrong in at least
 * four ways: free transfers now accumulate, a Wildcard or Free Hit zeroes the
 * charge entirely, the rollover cap has changed between seasons, and a manager
 * who takes a hit and then rolls back is not re-credited. `event_transfers_cost`
 * is FPL's own arithmetic and always agrees with the app.
 *
 * DIRECTION IS NOT CARRIED BY COLOUR. Red-out/green-in is FPL's own convention
 * and readers expect it, but it is reinforced by an arrow glyph AND the words
 * Out and In.
 *
 * PRICES ARE AS AT THE TRANSFER, not today. A defender bought at 4.5 who is now
 * 4.8 was still bought at 4.5. See `FplTransferSide.cost`.
 */

/* SCOPED TO THE TWO TRANSFER CHIPS, NOT TO "a chip is active". Bench Boost and
   Triple Captain do not touch transfers, so a Bench Boost week can perfectly
   well contain one ordinary −4 move, and that wants the ordinary layout. */
const TRANSFER_CHIPS = new Set(["wildcard", "freehit"]);

/* How many show before "Show all", and how many a list may hold before it gets
   that button at all: a button that reveals one row is worse than the row. */
const PAIRS_SHOWN = 4;
const LEDGER_SHOWN = 5;
const SLACK = 1;

const OUT_INK = "text-red-700 dark:text-result-loss";
const IN_INK = "text-emerald-700 dark:text-result-win";

function ArrowGlyph({ direction }: { direction: "in" | "out" }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className="h-3 w-3 shrink-0">
      <path
        d={direction === "in" ? "M6 10V2M3 5l3-3 3 3" : "M6 2v8M3 7l3 3 3-3"}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A row past the preview is hidden until `FplShowMore` around it opens. */
function rowClass(index: number, shown: number, total: number): string {
  return total > shown + SLACK && index >= shown
    ? "hidden group-data-[open=true]/more:flex animate-fade-in motion-reduce:animate-none!"
    : "flex";
}

/** Wraps a list in "Show all" only when it is long enough to need it. */
function Collapsible({
  total,
  shown,
  children,
}: {
  total: number;
  shown: number;
  children: React.ReactNode;
}) {
  if (total <= shown + SLACK) return children;
  return <FplShowMore total={total}>{children}</FplShowMore>;
}

/** "↓ Out" / "↑ In", over its column. */
function Heading({ direction }: { direction: "in" | "out" }) {
  return (
    <span
      className={`flex items-center gap-1 text-label-small ${direction === "in" ? IN_INK : OUT_INK}`}
    >
      <ArrowGlyph direction={direction} />
      {direction === "in" ? "In" : "Out"}
    </span>
  );
}

function nameOf(side: FplTransferSide): string {
  // A pick our nightly ingest has not met yet still renders. The bare element
  // id is poor, but a transfer showing only one of its two halves is worse.
  return side.player?.web_name ?? `Player ${side.elementId}`;
}

/** Links to his profile where we have one. The caller sets the layout. */
function PlayerLink({
  side,
  className,
  children,
}: {
  side: FplTransferSide;
  className: string;
  children: React.ReactNode;
}) {
  const slug = side.player?.slug;
  if (!slug) return <span className={className}>{children}</span>;
  return (
    <Link
      href={`/player/${slug}`}
      title={side.player?.player_name ?? nameOf(side)}
      className={`group/name rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${className}`}
    >
      {children}
    </Link>
  );
}

/* WHO ARRIVED IS THE LOUDER HALF, in both layouts: he is the one on the pitch
   beside this. */
function Name({ side, direction }: { side: FplTransferSide; direction: "in" | "out" }) {
  return (
    <span
      className={`min-w-0 truncate group-hover/name:underline ${
        direction === "in"
          ? "text-label-medium text-text-primary"
          : "text-body-medium text-text-primary/75"
      }`}
    >
      {nameOf(side)}
    </span>
  );
}

// ─── An ordinary week ─────────────────────────────────────────────────────────

function PairSide({ side, direction }: { side: FplTransferSide; direction: "in" | "out" }) {
  return (
    <PlayerLink side={side} className="flex min-w-0 flex-1 flex-col">
      <span className="sr-only">{direction === "in" ? "In: " : "Out: "}</span>
      <Name side={side} direction={direction} />
      <span className="text-stat-xs text-text-primary/65">
        {side.player?.club_short ? `${side.player.club_short} ` : ""}£
        {side.cost.toFixed(1)}m
      </span>
    </PlayerLink>
  );
}

function PairList({ moves }: { moves: FplTransferMove[] }) {
  return (
    <Collapsible total={moves.length} shown={PAIRS_SHOWN}>
      <div aria-hidden="true" className="flex gap-4">
        <span className="flex-1"><Heading direction="out" /></span>
        <span className="flex-1"><Heading direction="in" /></span>
      </div>
      <ul className="mt-1">
        {moves.map((move, i) => (
          <li
            // `time` alone is not unique: two swaps confirmed in the same
            // click can match to the second.
            key={`${move.time}-${move.playerIn.elementId}`}
            className={`gap-4 border-t border-text-primary/[0.06] py-2 first:border-t-0 last:pb-0 ${rowClass(i, PAIRS_SHOWN, moves.length)}`}
          >
            <PairSide side={move.playerOut} direction="out" />
            <PairSide side={move.playerIn} direction="in" />
          </li>
        ))}
      </ul>
    </Collapsible>
  );
}

// ─── A Wildcard or a Free Hit ─────────────────────────────────────────────────

/**
 * Who actually left and who actually arrived, once the back-and-forth is taken
 * out. Moves come oldest first. The prices kept are the first sale of a player
 * who left and the last purchase of one who stayed.
 */
function squadChanges(moves: FplTransferMove[]): {
  out: FplTransferSide[];
  in: FplTransferSide[];
} {
  const arrived = new Map<number, FplTransferSide>();
  const left = new Map<number, FplTransferSide>();
  for (const { playerIn, playerOut } of moves) {
    // Bought earlier this week and sold again: never really arrived.
    if (!arrived.delete(playerOut.elementId)) {
      left.set(playerOut.elementId, playerOut);
    }
    // Sold earlier this week and bought back: never really left.
    if (!left.delete(playerIn.elementId)) {
      arrived.set(playerIn.elementId, playerIn);
    }
  }
  const dearest = (a: FplTransferSide, b: FplTransferSide) => b.cost - a.cost;
  return {
    out: [...left.values()].sort(dearest),
    in: [...arrived.values()].sort(dearest),
  };
}

/* THE PRICE COMES FIRST. At the end of the row the Out column's prices sat
   against the In column's names and read as theirs: "10.4 Haaland". */
function LedgerColumn({ sides, direction }: { sides: FplTransferSide[]; direction: "in" | "out" }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-1.5">
        <Heading direction={direction} />
        <span aria-hidden="true" className="text-stat-xs text-text-primary/60">£m</span>
      </div>
      <ul aria-label={direction === "in" ? "Players in" : "Players out"} className="mt-1">
        {sides.map((side, i) => (
          <li key={side.elementId} className={rowClass(i, LEDGER_SHOWN, sides.length)}>
            <PlayerLink
              side={side}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 lg:min-h-7"
            >
              <span className="w-[4ch] shrink-0 text-right text-stat-xs text-text-primary/65">
                {side.cost.toFixed(1)}
              </span>
              <Name side={side} direction={direction} />
            </PlayerLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Ledger({ changes }: { changes: ReturnType<typeof squadChanges> }) {
  const total = Math.max(changes.in.length, changes.out.length);
  return (
    <Collapsible total={total} shown={LEDGER_SHOWN}>
      <div className="flex gap-3">
        <LedgerColumn sides={changes.out} direction="out" />
        <LedgerColumn sides={changes.in} direction="in" />
      </div>
    </Collapsible>
  );
}

// ─── The panel ────────────────────────────────────────────────────────────────

const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * The whole panel as one strip, for when the dossier owns the column.
 *
 * WHAT SURVIVES: whether a chip was played, how many moves, and the hit. The
 * individual pairs are what costs the height, and they are one deselect away —
 * the same trade `FplGameweekPanel`'s compact variant makes, and it is laid out
 * on the same line so the two strips stack as one surface.
 *
 * THE HIT KEEPS THE WORD "HIT" EVEN HERE, and that is the whole reason this is
 * a component rather than three spans inline. In compact mode this strip sits
 * DIRECTLY BENEATH the gameweek strip's own signed, coloured number — which is
 * "vs average" and means the opposite kind of thing. Two bare red numbers a few
 * pixels apart, one meaning "below average" and one meaning "points deducted",
 * is precisely the collision the note at the top of this file records being
 * found by screenshot. The label is what makes them different facts.
 *
 * NOTHING IS SHOWN FOR A FREE WEEK. `−4 hit` appears only when there is a hit;
 * a zero would be a third number competing with the two above it to say that
 * nothing happened.
 */
function CompactTransfers({
  chip,
  moves,
  transfers,
  cost,
}: {
  chip: { label: string } | null;
  moves: number;
  transfers: number;
  cost: number;
}) {
  return (
    <section
      aria-label="Transfers"
      className="mt-4 rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-2.5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="truncate text-eyebrow text-text-primary/70">
          {/* The chip's name replaces the word "Transfers" rather than joining
              it: on a Wildcard week the chip IS the headline, and "Transfers ·
              Wildcard · 15" makes the reader parse three things to learn one. */}
          {chip ? chip.label : "Transfers"}
        </h2>

        {moves === 0 ? (
          <p className="shrink-0 text-body-medium text-text-primary/45">None</p>
        ) : (
          <p className="shrink-0 text-stat-small text-text-primary/85">
            {transfers}
            <span className="ml-1 text-eyebrow text-text-primary/35">
              {transfers === 1 ? "move" : "moves"}
            </span>
            {cost > 0 && (
              <span
                className="ml-2 text-result-loss"
                title={`${cost} points deducted for transfers beyond your free ones`}
              >
                −{cost}
                <span className="ml-1 text-eyebrow text-result-loss/70">
                  hit
                </span>
              </span>
            )}
          </p>
        )}
      </div>
    </section>
  );
}

export function FplTransfersPanel({
  squad,
  variant = "full",
}: {
  squad: FplSquad;
  /**
   * `"full"` has NO FRAME OF ITS OWN: it is the lower half of the gameweek
   * recap panel (`FplGameweekPanel`), which draws the box.
   *
   * `"compact"` is a framed one-line strip, for a column shared with the
   * dossier.
   */
  variant?: "full" | "compact";
}) {
  const moves = squad.transferMoves;
  const { transfers, transfersCost } = squad.summary;
  const chip = squad.chips.find((c) => c.name === squad.activeChip) ?? null;
  const isChipWeek =
    squad.activeChip !== null && TRANSFER_CHIPS.has(squad.activeChip);

  if (variant === "compact") {
    return <CompactTransfers chip={chip} moves={moves.length} transfers={transfers} cost={transfersCost} />;
  }

  const changes = isChipWeek ? squadChanges(moves) : null;

  // Said plainly rather than by rendering nothing: a heading over an empty
  // space reads as something that failed to load.
  let made: string;
  if (moves.length === 0) made = "None this gameweek";
  else if (changes === null) made = `${transfers} made`;
  else if (changes.in.length === 0) made = "Every change was undone before the deadline";
  else {
    made = `${count(changes.in.length, "player")} changed`;
    if (transfers > changes.in.length) made += ` over ${count(transfers, "transfer")}`;
  }

  return (
    <section aria-labelledby="fpl-transfers">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h3 id="fpl-transfers" className="text-label-medium text-text-primary">
          Transfers
        </h3>
        {isChipWeek && chip && <FplChipBadge name={chip.name} label={chip.label} />}
      </div>

      <p className="mt-0.5 text-body-small text-text-primary/65">
        {made}
        {moves.length > 0 && (
          <>
            {", "}
            {transfersCost > 0 ? (
              <span
                className={`text-label-small ${OUT_INK}`}
                title={`${transfersCost} points deducted for transfers beyond your free ones`}
              >
                −{transfersCost} hit
              </span>
            ) : (
              "no points hit"
            )}
          </>
        )}
      </p>

      {moves.length > 0 && (changes === null || changes.in.length > 0) && (
        <div className="mt-3">
          {changes ? <Ledger changes={changes} /> : <PairList moves={moves} />}
        </div>
      )}
    </section>
  );
}
