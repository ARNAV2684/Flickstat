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
   fifteen swaps at no cost and the individual pairs stop being the story — the
   fact a chip was burned is. Collapsed behind a `<details>`, which gives the
   disclosure for free and keeps this a server component.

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
            className="min-w-0 truncate rounded-[3px] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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

function MoveList({ squad }: { squad: FplSquad }) {
  return (
    <ul className="divide-y divide-text-primary/[0.05]">
      {squad.transferMoves.map((move) => (
        <li
          // `time` alone is not unique — two swaps confirmed in the same click
          // land on timestamps that can match to the second, which is exactly
          // the sample the live API returned while this was being built.
          key={`${move.time}-${move.playerIn.elementId}`}
          className="flex flex-col gap-1 py-2.5"
        >
          <Side side={move.playerOut} direction="out" />
          <Side side={move.playerIn} direction="in" />
        </li>
      ))}
    </ul>
  );
}

export function FplTransfersPanel({ squad }: { squad: FplSquad }) {
  const moves = squad.transferMoves;
  const { transfers, transfersCost } = squad.summary;
  const chip = squad.chips.find((c) => c.name === squad.activeChip) ?? null;
  const collapsed = squad.activeChip !== null && TRANSFER_CHIPS.has(squad.activeChip);

  return (
    <section
      aria-label="Transfers"
      className="mt-4 rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3.5"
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
      ) : collapsed && chip ? (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-baseline justify-between gap-2 py-2 text-[13px] text-text-primary/70 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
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
