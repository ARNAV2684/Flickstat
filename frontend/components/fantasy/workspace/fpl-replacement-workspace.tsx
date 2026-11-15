"use client";

import { useSearchParams } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import {
  fplTeamHref,
  parseStretchStep,
  type StretchStep,
  parseGameweek,
} from "@/lib/utils/fpl-replacements";
import { overBudgetBy } from "@/lib/utils/fpl-suggest";
import { useAffordableBand } from "../replacements/affordable-cache";
import { FplReplacementTable } from "../replacements/replacement-table";
import { useFplSelection } from "../replacements/selection-context";
import { DEFAULT_LENS, lensFor, type LensKey } from "./lenses";
import { useStretchBand } from "./use-stretch-band";
import {
  FplWorkspaceToolbar,
  type ClubOption,
  type Reach,
} from "./workspace-toolbar";

/**
 * The workspace's right pane: every player in the position who could replace
 * the selected one, with the controls to narrow them.
 *
 * ONE TABLE, NOT TWO. The page used to draw "Can afford now" and "Needs £x
 * more" as separate tables; here the stretch band is merged into the
 * affordable one and the "Suggested" order sorts over-budget players into the
 * last group ("Over budget, ruled out or not allowed"), each row saying how
 * much more he needs. Sorting by a column then sorts them all together, which
 * is the comparison two tables could never make.
 *
 * THE REACH IS STATE HERE, MIRRORED INTO `?st=` WITHOUT A NAVIGATION. A
 * `<Link>` to `?st=` re-runs the squad's server boundary, which would unmount
 * this pane and throw away the reader's search, lens and sort on every click.
 * `history.replaceState` updates the URL (so a refresh or a share keeps it)
 * and Next keeps `useSearchParams` in step without a server round trip.
 * "Exact" has no URL form — `st` only knows the three rungs — so choosing it
 * leaves the URL alone.
 *
 * Search is deferred (`useDeferredValue`), so typing stays responsive while a
 * few hundred rows re-filter and re-sort behind it.
 */

const PLURAL: Record<string, string> = {
  GKP: "goalkeepers",
  DEF: "defenders",
  MID: "midfielders",
  FWD: "forwards",
};

function money(value: number): string {
  return `£${value.toFixed(1)}m`;
}

function matches(row: FplCandidate, needle: string): boolean {
  if (!needle) return true;
  return [row.web_name, row.player_name ?? "", row.club, row.club_short].some(
    (field) => field.toLowerCase().includes(needle),
  );
}

export function FplReplacementWorkspace({
  variant = "page",
}: {
  /**
   * `page` — the desktop workspace, with its own heading and budget block.
   * `drawer` — the phone's replacements drawer, whose pinned header already
   * says who and what the budget is; repeating them would spend the first
   * two hundred pixels of a phone screen on words already on it.
   */
  variant?: "page" | "drawer";
} = {}) {
  const { selectedElementId, compare, setCompare } = useFplSelection();
  const searchParams = useSearchParams();
  const gameweek = parseGameweek(searchParams.get("gw"));

  const [reach, setReach] = useState<Reach>(() =>
    parseStretchStep(searchParams.get("st") ?? undefined),
  );
  const [query, setQuery] = useState("");
  const [lens, setLens] = useState<LensKey>(DEFAULT_LENS);
  const [club, setClub] = useState<number | null>(null);
  const needle = useDeferredValue(query.trim().toLowerCase());

  const band = useAffordableBand(selectedElementId, gameweek);
  const stretch = useStretchBand(selectedElementId, gameweek, reach);
  const ok = band !== null && band.state === "ok" ? band.data : null;

  function changeReach(next: Reach) {
    setReach(next);
    if (next !== 0) {
      window.history.replaceState(
        null,
        "",
        fplTeamHref({ gw: gameweek }, { st: next as StretchStep }),
      );
    }
  }

  // Affordable first, then the stretch rows — deduplicated by id, though the
  // two bands are disjoint by construction (at or under / above the budget).
  const merged = useMemo(() => {
    if (!ok) return [];
    const extra = reach === 0 || !stretch.data ? [] : stretch.data.band.rows;
    const seen = new Set(ok.band.rows.map((r) => r.fpl_element_id));
    return [...ok.band.rows, ...extra.filter((r) => !seen.has(r.fpl_element_id))];
  }, [ok, reach, stretch.data]);

  // Club options from the whole list, so choosing a club never empties the
  // menu of the others. Counted against the budget, as the option text says.
  const clubs = useMemo<ClubOption[]>(() => {
    if (!ok) return [];
    const byCode = new Map<number, ClubOption>();
    for (const row of merged) {
      const entry = byCode.get(row.fpl_team_code) ?? {
        code: row.fpl_team_code,
        name: row.club,
        affordable: 0,
      };
      if (overBudgetBy(row, ok.budget) <= 0) entry.affordable += 1;
      byCode.set(row.fpl_team_code, entry);
    }
    return [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [merged, ok]);

  const filtered = useMemo(
    () =>
      merged.filter(
        (row) =>
          (club === null || row.fpl_team_code === club) && matches(row, needle),
      ),
    [merged, club, needle],
  );

  // ── Nothing selected, still loading, or failed ──
  if (selectedElementId === null) {
    return (
      <Notice>
        Pick a player on the mini pitch to see who could replace him.
      </Notice>
    );
  }
  if (band === null) return <WorkspaceSkeleton />;
  if (!ok) {
    return (
      <Notice>
        {band.state === "unknown_player"
          ? "We don’t hold a profile for this player yet — FPL added him more recently than our last import."
          : "We couldn’t load replacements just now. Pick him again in a moment."}
      </Notice>
    );
  }

  const { outgoing, outgoingRow, bank, budget, budgetIsOptimistic } = ok;
  const plural = PLURAL[outgoing.position_short] ?? "players";
  const fullName = outgoing.player_name ?? outgoing.web_name;
  const inBudget = filtered.filter((r) => overBudgetBy(r, budget) <= 0).length;
  const overBudget = filtered.length - inBudget;
  const hiddenByFilters = merged.length - filtered.length;
  const clubName = clubs.find((c) => c.code === club)?.name ?? null;

  // For the empty state: the cheapest player who matches the search and club
  // among everything loaded, ignoring the reach — "nobody within £5.6m" is
  // more useful with "the cheapest is £5.9m" beside it.
  const cheapestOutside =
    filtered.length === 0
      ? ([...ok.band.rows, ...(stretch.data?.band.rows ?? [])]
          .filter(
            (r) =>
              (club === null || r.fpl_team_code === club) && matches(r, needle),
          )
          .sort((a, b) => a.price - b.price)[0] ?? null)
      : null;

  return (
    <section
      aria-labelledby="workspace-heading"
      className="flex min-w-0 flex-col gap-4"
    >
      {/* ── Who, and what he frees up ── */}
      <header
        hidden={variant === "drawer"}
        className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2"
      >
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
            Replacements
          </p>
          <h2
            id="workspace-heading"
            data-workspace-heading
            tabIndex={-1}
            className="mt-1 text-[22px] font-bold leading-tight tracking-tight text-text-primary focus:outline-none"
          >
            Replace {fullName}
          </h2>
          <p className="mt-0.5 font-mono text-[12px] tabular-nums text-text-primary/60">
            {outgoing.position_short} · {outgoing.club_short} ·{" "}
            {money(outgoing.price)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
            Budget
          </p>
          <p className="mt-1 font-mono text-[22px] font-bold leading-tight tabular-nums text-text-primary">
            {money(budget)}
          </p>
          <p className="mt-0.5 font-mono text-[12px] tabular-nums text-text-primary/55">
            {money(outgoing.price)} + {money(bank)} in the bank
          </p>
        </div>
      </header>

      {/* THE SELLING-PRICE ASSUMPTION, IN WORDS, ONLY WHEN IT CAN BE WRONG.
          FPL pays out the purchase price plus half of any rise, and the
          purchase price needs the manager's FPL login, so the budget assumes
          today's price — exact unless he has risen. An unconditional
          disclaimer on a usually-exact number trains people to ignore it. */}
      {budgetIsOptimistic && (
        <p className="rounded-[10px] border border-text-primary/[0.07] bg-text-primary/[0.02] px-3 py-2 text-[12.5px] leading-relaxed text-text-primary/60">
          This assumes he sells at {money(outgoing.price)}. He has risen since
          the season started and FPL only returns half a rise, so your real
          budget may be up to £0.2m lower — a stretch of +0.2 covers the gap.
        </p>
      )}

      <FplWorkspaceToolbar
        query={query}
        onQuery={setQuery}
        lens={lens}
        onLens={setLens}
        club={club}
        onClub={setClub}
        clubs={clubs}
        reach={reach}
        onReach={changeReach}
        positionPlural={plural}
      />

      {stretch.failed && reach !== 0 && (
        <p role="status" className="text-[12px] text-text-primary/60">
          We couldn’t load the players up to {money(reach)} over budget just
          now. Pick the stretch again in a moment.
        </p>
      )}

      <div
        aria-busy={stretch.isStale}
        className={`transition-opacity duration-150 motion-reduce:transition-none ${
          stretch.isStale ? "opacity-70" : ""
        }`}
      >
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-[12px] border border-dashed border-text-primary/[0.12] px-4 py-8 text-center">
            <p className="max-w-[56ch] text-[13px] leading-relaxed text-text-primary/65">
              No {plural}
              {clubName ? ` at ${clubName}` : ""}
              {needle ? ` matching “${query.trim()}”` : ""} within{" "}
              {money(reach === 0 ? budget : budget + reach)}.
              {cheapestOutside &&
                overBudgetBy(cheapestOutside, budget) > 0 &&
                ` Cheapest is ${cheapestOutside.web_name} at ${money(cheapestOutside.price)}.`}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {reach !== 0.5 && (
                <button
                  type="button"
                  onClick={() => changeReach(0.5)}
                  className="cursor-pointer rounded-[10px] border border-orange-200 bg-orange-50 px-3 py-2 text-[13px] font-semibold text-orange-500 hover:bg-orange-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 dark:border-orange-500/30 dark:bg-orange-500/[0.08] dark:hover:bg-orange-500/[0.14]"
                >
                  Show up to £0.5m over budget
                </button>
              )}
              {(club !== null || needle) && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setClub(null);
                  }}
                  className="cursor-pointer rounded-[10px] border border-text-primary/15 px-3 py-2 text-[13px] font-semibold text-text-primary/75 hover:bg-text-primary/[0.05] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
                >
                  Clear search and club
                </button>
              )}
            </div>
          </div>
        ) : (
          <FplReplacementTable
            rows={filtered}
            outgoingRow={outgoingRow}
            outgoingSlug={outgoing.slug}
            caption={`Replacements for ${fullName}, budget ${money(budget)}.`}
            groupLabels={[
              "Suggested in",
              `All other ${plural} in budget`,
              "Over budget, ruled out or not allowed",
            ]}
            columnKeys={lensFor(lens).columns}
            budget={budget}
            onCompare={setCompare}
            comparingId={compare?.fpl_element_id ?? null}
            // Back to "Suggested" for a new player or gameweek — never for a
            // keystroke, a lens or a club, which narrow the same list.
            resetKey={`${selectedElementId}|${gameweek ?? ""}`}
          />
        )}
      </div>

      {/* ── The footer counts ── */}
      <p className="font-mono text-[12px] tabular-nums text-text-primary/55">
        {inBudget} in budget
        {reach !== 0 && ` · ${overBudget} up to ${money(reach)} over`}
        {hiddenByFilters > 0 && ` · ${hiddenByFilters} hidden by search or club`}
      </p>
    </section>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-[12px] border border-dashed border-text-primary/[0.12] px-4 py-8 text-center text-[13px] text-text-primary/60">
      {children}
    </p>
  );
}

function WorkspaceSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading replacements"
      className="flex animate-pulse flex-col gap-4 motion-reduce:animate-none"
    >
      <div className="h-[64px] w-2/3 rounded-[10px] bg-text-primary/[0.04]" />
      <div className="h-10 rounded-[10px] bg-text-primary/[0.04]" />
      <div className="h-[420px] rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.015]" />
    </div>
  );
}
