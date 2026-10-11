import Link from "next/link";
import type { FplSquad, FplTransferSide } from "@/lib/queries/fpl-team";

/**
 * What changed in the squad this gameweek, and what it cost.
 *
 * ONLY ANSWERABLE BECAUSE OF A SECOND ENDPOINT. A gameweek's `picks` say who is
 * in the squad; they say nothing about who left to make room. `entry_history`
 * carries `event_transfers` and `event_transfers_cost` — a count and a points
 * hit — but no element ids at all. The identities come from
 * `entry/{id}/transfers/`, fetched once for the whole season and filtered by
 * event, which is why switching gameweeks costs no extra request.
 *
 * THE HIT IS A LABELLED ROW, NEVER A BARE −4, and that is a correction rather
 * than a preference. Two other places on this page already render a red minus
 * number: the summary bar, where it means a transfer hit, and the gameweek
 * panel's "vs average", where it means below average. FPL_TEAM_PAGE_PLAN.md
 * records that collision being found by screenshot rather than by types. A
 * third unlabelled one directly beneath the second would be the same bug
 * again, so this one always carries the words "Points hit".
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
 * OUT and IN — colour alone is the highest-severity accessibility failure in
 * the house UX set, and a red/green pair is its textbook case.
 *
 * PRICES ARE AS AT THE TRANSFER, not today. A defender bought at 4.5 who is now
 * 4.8 was still bought at 4.5, and a historical gameweek claiming otherwise
 * would quietly rewrite what happened. See `FplTransferSide.cost`.
 */

/* ── The chip collapse ──
   A Wildcard or Free Hit rewrites the whole squad, so those weeks carry ten to
   fifteen swaps at no cost. The `<details>` gives the disclosure for free and
   keeps this a server component.

   IT NOW OPENS BY DEFAULT WHEN THERE IS ROOM, which is a reversal. The original
   reasoning was that on a chip week the individual pairs stop being the story
   and the burned chip is — true of the SUMMARY, false of the panel: a manager
   looking at their own Wildcard week wants to see what they actually did, and
   hiding fifteen moves behind a "Show" they have to find is hiding the only
   week where the panel has anything substantial to say. The real constraint was
   always vertical space, so that is what it keys off now — open in `full`,
   collapsed in `compact` where the dossier owns the column. Either way it is a
   `<details>`, so the reader can close it.

   SCOPED TO THE TWO TRANSFER CHIPS, NOT TO "a chip is active". Bench Boost and
   Triple Captain do not touch transfers, so a Bench Boost week can perfectly
   well contain one ordinary −4 move — and collapsing that would hide the exact
   thing the panel exists to show. */
const TRANSFER_CHIPS = new Set(["wildcard", "freehit"]);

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

function money(v: number): string {
  return `£${v.toFixed(1)}m`;
}

/** One half of a swap: direction, who, and what they cost at the time. */
function Side({
  side,
  direction,
}: {
  side: FplTransferSide;
  direction: "in" | "out";
}) {
  const incoming = direction === "in";
  const player = side.player;

  // A pick our nightly ingest has not met yet still renders — the bare element
  // id is poor, but a transfer showing only one of its two halves is worse.
  const name = player?.web_name ?? `Player ${side.elementId}`;
  const meta = player
    ? [player.position_short, player.club_short].filter(Boolean).join(" · ")
    : null;

  const label = (
    <span className="truncate text-[13px] font-semibold text-text-primary/85">
      {name}
    </span>
  );

  return (
    <div className="flex items-center gap-2">
      <span
        className={`flex items-center gap-1 ${
          incoming ? "text-result-win" : "text-result-loss"
        }`}
      >
        <ArrowGlyph direction={direction} />
        <span className="font-mono text-[10px] font-bold uppercase tracking-[1px]">
          {incoming ? "In" : "Out"}
        </span>
      </span>

      <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
        {player?.slug ? (
          <Link
            href={`/player/${player.slug}`}
            className="min-w-0 truncate rounded-[3px] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
            title={player.player_name ?? name}
          >
            {label}
          </Link>
        ) : (
          label
        )}
        {meta && (
          <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.5px] text-text-primary/30">
            {meta}
          </span>
        )}
      </span>

      <span className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-text-primary/55">
        {money(side.cost)}
      </span>
    </div>
  );
}

/**
 * The swaps, as a grid that widens with the column.
 *
 * A WILDCARD WEEK IS FIFTEEN MOVES, which is thirty rows of name-and-price in
 * a single column — the reason these used to be collapsed on sight. This panel
 * shares the column the dossier widened, so at full width three moves sit
 * side by side and the same fifteen take five rows instead of fifteen. That is
 * what makes opening them by default affordable.
 *
 * A MOVE IS ONE GRID CELL, not two, so the OUT and its IN never split across a
 * column break. `divide-y` cannot survive wrapping — it only draws down a
 * single flow — so the hairlines move onto the items themselves and the first
 * row of each layout has its top border cleared.
 */
function MoveList({ squad }: { squad: FplSquad }) {
  return (
    <ul className="grid grid-cols-1 gap-x-6 *:border-t *:border-text-primary/[0.05] *:first:border-t-0 @[520px]:grid-cols-2 @[520px]:[&>*:nth-child(-n+2)]:border-t-0 @[860px]:grid-cols-3 @[860px]:[&>*:nth-child(-n+3)]:border-t-0">
      {squad.transferMoves.map((move) => (
        <li
          // `time` alone is not unique — two swaps confirmed in the same click
          // land on timestamps that can match to the second, which is exactly
          // the sample the live API returned while this was being built.
          key={`${move.time}-${move.playerIn.elementId}`}
          className="flex min-w-0 flex-col gap-1 py-2.5"
        >
          <Side side={move.playerOut} direction="out" />
          <Side side={move.playerIn} direction="in" />
        </li>
      ))}
    </ul>
  );
}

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
        <h2 className="truncate font-mono text-[12px] font-bold uppercase tracking-[1.5px] text-text-primary/70">
          {/* The chip's name replaces the word "Transfers" rather than joining
              it: on a Wildcard week the chip IS the headline, and "Transfers ·
              Wildcard · 15" makes the reader parse three things to learn one. */}
          {chip ? chip.label : "Transfers"}
        </h2>

        {moves === 0 ? (
          <p className="shrink-0 text-[13px] text-text-primary/45">None</p>
        ) : (
          <p className="shrink-0 font-mono text-[14px] font-semibold tabular-nums text-text-primary/85">
            {transfers}
            <span className="ml-1 text-[11px] font-bold uppercase tracking-[1px] text-text-primary/35">
              {transfers === 1 ? "move" : "moves"}
            </span>
            {cost > 0 && (
              <span
                className="ml-2 text-result-loss"
                title={`${cost} points deducted for transfers beyond your free ones`}
              >
                −{cost}
                <span className="ml-1 text-[11px] font-bold uppercase tracking-[1px] text-result-loss/70">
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
   * `"compact"` while a player is selected and the dossier has the column —
   * the same contract `FplGameweekPanel` uses, and for the same reason. It is
   * a collapse, not a different panel.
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

  return (
    <section
      aria-label="Transfers"
      // `@container` so `MoveList` can wrap into two and three columns. The
      // panel is measured, not the viewport: this column is the page minus the
      // pitch, and the pitch's width comes from viewport HEIGHT.
      className="@container mt-4 rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3.5"
    >
      <h2 className="mb-1 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
        Transfers
      </h2>

      {moves.length === 0 ? (
        // Said plainly rather than by rendering nothing. This panel sits in a
        // fixed slot, and an empty box with only a heading reads as something
        // that failed to load rather than as a quiet gameweek.
        <p className="py-2 text-[13px] text-text-primary/45">
          No transfers this gameweek.
        </p>
      ) : isChipWeek && chip ? (
        // `open`, because this is the `full` variant — the column is not
        // shared and fifteen moves cost five rows at this width. See the note
        // on TRANSFER_CHIPS for why this reversed.
        <details open className="group">
          <summary className="flex cursor-pointer list-none items-baseline justify-between gap-2 py-2 text-[13px] text-text-primary/70 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500">
            <span>
              <span className="font-semibold text-text-primary/85">
                {chip.label}
              </span>{" "}
              played · {transfers} transfer{transfers === 1 ? "" : "s"}
            </span>
            <span className="shrink-0 font-mono text-[11px] uppercase tracking-[1px] text-text-primary/35 group-open:hidden">
              Show
            </span>
            <span className="hidden shrink-0 font-mono text-[11px] uppercase tracking-[1px] text-text-primary/35 group-open:inline">
              Hide
            </span>
          </summary>
          <MoveList squad={squad} />
        </details>
      ) : (
        <MoveList squad={squad} />
      )}

      {moves.length > 0 && (
        <div className="mt-1 border-t border-text-primary/[0.05] pt-2">
          <div className="flex items-baseline justify-between gap-3 py-1">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
              Points hit
            </span>
            <span
              className={`font-mono text-[14px] font-semibold tabular-nums ${
                transfersCost > 0 ? "text-result-loss" : "text-text-primary/50"
              }`}
              title={
                transfersCost > 0
                  ? `${transfersCost} points deducted for transfers beyond your free ones`
                  : "No points deducted — these transfers were free"
              }
            >
              {/* A true minus sign, and the word above it. Never a bare glyph:
                  see the note at the top of this file. */}
              {transfersCost > 0 ? `−${transfersCost}` : "0"}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
