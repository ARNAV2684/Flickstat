"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { FplAffordableReplacements } from "@/lib/queries/fpl-team";
import { useFplSelection } from "../replacements/selection-context";
import {
  FplReplacementPicker,
  Notice,
  STILL,
  STILL_WITHIN,
} from "./replacement-picker";
import { useReplacementList } from "./use-replacement-list";
import type { SquadLine } from "./workspace-band";
import { FplWorkspacePlayer } from "./workspace-player";

/**
 * The replacements workspace (desktop): choose on the left, see him on the
 * right.
 *
 * THE RIGHT SIDE ALWAYS SHOWS SOMEBODY. Until the reader chooses, that is the
 * first player in the list, and it is worked out here rather than written into
 * `compare`: `compare` means "the reader picked him", and it is what the rail
 * goes on comparing after they go back to the team.
 */
export function FplReplacementWorkspace({
  lines,
  asOf,
}: {
  /** The squad by line, with its cards rendered on the server. */
  lines: SquadLine[];
  /** "Squad as of Gameweek 12", also from the server. */
  asOf: ReactNode;
}) {
  const { selectedElementId, compare, setCompare, closeWorkspace } =
    useFplSelection();
  const list = useReplacementList();
  const root = useRef<HTMLDivElement>(null);

  const mine =
    lines
      .flatMap((l) => l.players)
      .find((p) => p.elementId === selectedElementId) ?? null;
  const candidate = compare ?? list.rows[0] ?? null;

  // The list's own order, whatever it is sorted by, and round again at the end.
  const index = candidate
    ? list.rows.findIndex((r) => r.fpl_element_id === candidate.fpl_element_id)
    : -1;
  const nextIndex = list.rows.length === 0 ? -1 : (index + 1) % list.rows.length;
  const hasNext = nextIndex !== -1 && nextIndex !== index;

  // "Next player" can step past the bottom of the screen, or past the rows
  // drawn so far. Bring the new row back into view once it exists.
  const follow = useRef<number | null>(null);
  useEffect(() => {
    if (follow.current === null) return;
    const row = root.current?.querySelector(
      `[data-row-id="${follow.current}"]`,
    );
    if (!row) return;
    follow.current = null;
    row.scrollIntoView({ block: "nearest" });
  }, [compare, list.visible]);

  function goNext() {
    const next = list.rows[nextIndex];
    follow.current = next.fpl_element_id;
    list.reveal(nextIndex);
    setCompare(next);
  }

  return (
    <div ref={root}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <button
          type="button"
          onClick={closeWorkspace}
          className="inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-[8px] text-label-medium text-text-primary/85 transition-colors duration-150 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to team
          <kbd className="rounded-[4px] border border-text-primary/20 px-1 text-stat-xs text-text-primary/65">
            Esc
          </kbd>
        </button>
        {asOf}
      </div>

      <header className="mt-1 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2
          id="workspace-heading"
          data-workspace-heading
          tabIndex={-1}
          className="text-title-large text-text-primary focus:outline-none"
        >
          {mine ? `Replace ${mine.fullName}` : "Replace a player"}
        </h2>
        {list.ok && <Money replacements={list.ok} />}
      </header>

      {/* The list gives way first: 802px is what the other side, the gap and the
          page's padding need for three columns of stats. */}
      <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:grid-cols-[clamp(400px,min(36.4vw,100vw-802px),600px)_minmax(0,1fr)] xl:gap-8">
        {selectedElementId === null ? (
          <Notice>
            Choose one of your players on the grass to see who could replace
            him.
          </Notice>
        ) : (
          <FplReplacementPicker
            list={list}
            position={list.ok?.outgoing.position_short ?? mine?.position ?? null}
            selectedId={candidate?.fpl_element_id ?? null}
            onSelect={setCompare}
          />
        )}
        <FplWorkspacePlayer
          lines={lines}
          outgoing={list.ok?.outgoingRow ?? null}
          candidate={candidate}
          budget={list.ok?.budget ?? 0}
          loading={selectedElementId !== null && list.band === null}
          onNext={hasNext ? goNext : undefined}
        />
      </div>
    </div>
  );
}

/** What there is to spend, and where it comes from. */
function Money({ replacements }: { replacements: FplAffordableReplacements }) {
  const { outgoing, bank, budget } = replacements;
  return (
    <div className="flex items-center gap-3">
      <p className="text-stat-medium text-text-primary">
        £{budget.toFixed(1)}m
      </p>
      <div className="text-body-small text-text-primary/80">
        <p>
          to spend: £{outgoing.price.toFixed(1)}m for {outgoing.web_name} + £
          {bank.toFixed(1)}m in the bank
        </p>
        <OptimisticBudget replacements={replacements} />
      </div>
    </div>
  );
}

/**
 * THE SELLING-PRICE ASSUMPTION, IN WORDS, ONLY WHEN IT CAN BE WRONG. FPL pays
 * out the purchase price plus half of any rise, and the purchase price needs
 * the manager's FPL login, so the budget assumes today's price: exact unless he
 * has risen. A disclaimer on a usually-exact number trains people to ignore it.
 */
function OptimisticBudget({
  replacements,
}: {
  replacements: FplAffordableReplacements;
}) {
  if (!replacements.budgetIsOptimistic) return null;
  return (
    <p
      title="FPL gives back only half of a price rise when you sell, and we can't see what you paid."
      className="text-body-small text-text-primary/65"
    >
      Could be up to £0.2m less, as his price has risen
    </p>
  );
}

/**
 * The same players inside the phone's drawer, whose pinned header already says
 * who and how much. Here they are the table of every stat, swiped sideways.
 * Choosing a player sets `compare`, and the compare layer opens over the
 * drawer by itself.
 */
export function FplReplacementDrawerBody() {
  const { compare, setCompare } = useFplSelection();
  const list = useReplacementList();
  return (
    <div className={STILL_WITHIN}>
      {list.ok?.budgetIsOptimistic && (
        <div className={STILL}>
          <OptimisticBudget replacements={list.ok} />
        </div>
      )}
      <FplReplacementPicker
        layout="table"
        list={list}
        position={list.ok?.outgoing.position_short ?? null}
        selectedId={compare?.fpl_element_id ?? null}
        onSelect={setCompare}
      />
    </div>
  );
}
