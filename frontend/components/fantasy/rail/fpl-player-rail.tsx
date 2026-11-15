"use client";

import { ArrowRight, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { FplPlayerDossier } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { DOSSIER_STATUS_COPY, useDossierEntry } from "../dossier/dossier-context";
import { FplDossierSignals } from "../dossier/dossier-signals";
import { FplPlayerPhoto } from "../fpl-player-photo";
import type { FplDossierSuggestion } from "../fpl-squad-signals";
import { useAffordableBand } from "../replacements/affordable-cache";
import { parseGameweek } from "../replacements/replacements-section";
import { useFplSelection } from "../replacements/selection-context";
import { FplRailStats } from "./rail-stats";
import { FplSuggestedIn } from "./suggested-in";

/**
 * The right-hand rail beside the pitch, from `lg` up.
 *
 * ONE COLUMN, THREE STATES, and the click on a pitch card is what moves it
 * between them:
 *
 *   nothing selected   "No player selected" + a few of your fifteen worth
 *                      opening first (`dossierSuggestions`, decided on the
 *                      server — only ids and strings arrive here)
 *   selected           who he is, the facts worth knowing, four groups of
 *                      numbers, his next five, and "Suggested in"
 *   (Phase 3)          a head-to-head against one candidate
 *
 * IT REPLACES THE DOSSIER COLUMN ON A DESKTOP, not the dossier cache. It reads
 * the same `useDossierEntry` the mobile sheet does, so the two surfaces never
 * fetch twice or describe one player two ways.
 *
 * "SUGGESTED IN" NEEDS THE AFFORDABLE BAND ON SELECTION, which used to wait for
 * a button press. It now loads as the player opens, through the shared
 * `affordable-cache` — so pressing for the full list afterwards costs nothing.
 *
 * THE GAMEWEEK FOR THE DOSSIER IS THE SERVER'S RESOLVED ONE; for the band it is
 * the URL's, exactly as the replacements section reads it, so the two share a
 * cache key. Safe to read the URL here: the rail renders inside the squad's
 * Suspense boundary.
 */

const PLURAL: Record<string, string> = {
  GKP: "goalkeepers",
  DEF: "defenders",
  MID: "midfielders",
  FWD: "forwards",
};

const REASON_TONE: Record<FplDossierSuggestion["reason"], string> = {
  Flagged: "text-amber-700 dark:text-amber-300",
  Fixtures: "text-text-primary/60",
  Selling: "text-red-700 dark:text-result-loss",
  Form: "text-red-700 dark:text-result-loss",
};

export function FplPlayerRail({
  gameweek,
  suggestions,
  bank,
}: {
  /** `squad.gameweek.id` — the RESOLVED gameweek the pitch shows. */
  gameweek: number;
  suggestions: FplDossierSuggestion[];
  /** In the bank, £m. */
  bank: number;
}) {
  const { selectedElementId } = useFplSelection();

  return (
    <aside
      aria-label={selectedElementId === null ? "Player" : "Selected player"}
      className="overflow-hidden rounded-[14px] border border-orange-500/25 bg-text-primary/[0.015]"
    >
      {selectedElementId === null ? (
        <RailEmpty suggestions={suggestions} bank={bank} />
      ) : (
        <RailSelected elementId={selectedElementId} gameweek={gameweek} />
      )}
    </aside>
  );
}

// ─── Nothing selected ─────────────────────────────────────────────────────────

function RailEmpty({
  suggestions,
  bank,
}: {
  suggestions: FplDossierSuggestion[];
  bank: number;
}) {
  const { toggle } = useFplSelection();

  return (
    <div className="flex flex-col gap-5 px-5 pb-5 pt-6">
      <div className="flex flex-col items-center gap-2.5 text-center">
        <span className="flex size-14 items-center justify-center rounded-full border-[1.5px] border-dashed border-orange-500/60 bg-orange-500/[0.06]">
          <UserRound aria-hidden="true" className="size-6 text-orange-500" strokeWidth={1.8} />
        </span>
        <h2 className="text-[17px] font-bold tracking-tight text-text-primary">
          No player selected
        </h2>
        <p className="max-w-[300px] text-[13px] leading-relaxed text-text-primary/60">
          Tap any player on the pitch or bench to see his numbers, his next
          fixtures and who could replace him.
        </p>
      </div>

      {suggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
            Worth a look first
          </p>
          <ul className="flex flex-col gap-2">
            {suggestions.map((s) => {
              const colour = s.teamColour ? lightenIfVisible(s.teamColour) : null;
              return (
                <li key={s.elementId}>
                  <button
                    type="button"
                    onClick={() => toggle(s.elementId)}
                    aria-label={`${s.name}. ${s.reason}: ${s.detail}`}
                    className="group flex w-full cursor-pointer items-center gap-3 rounded-[10px] border border-text-primary/[0.08] bg-text-primary/[0.02] px-3 py-2.5 text-left transition-colors duration-150 ease-out hover:border-text-primary/20 hover:bg-text-primary/[0.05] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
                  >
                    <span
                      aria-hidden="true"
                      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-text-primary/[0.08] font-mono text-[11px] font-bold text-text-primary/85"
                      style={colour ? { background: `${colour}55` } : undefined}
                    >
                      {s.clubShort}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-text-primary/90">
                        {s.name}
                      </span>
                      <span className={`block truncate text-[12px] ${REASON_TONE[s.reason]}`}>
                        {s.detail}
                      </span>
                    </span>
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-text-primary/40 transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="border-t border-text-primary/[0.06] pt-3 font-mono text-[12px] tabular-nums text-text-primary/60">
        Bank £{bank.toFixed(1)}m
      </p>
    </div>
  );
}

// ─── A player selected ────────────────────────────────────────────────────────

function RailSelected({
  elementId,
  gameweek,
}: {
  elementId: number;
  gameweek: number;
}) {
  const entry = useDossierEntry(elementId, gameweek);

  // Null = asked, nothing back yet. See `useDossierEntry`.
  if (entry === null || entry.status === "loading") return <RailSkeleton />;
  // Not one of the fifteen — the page around the rail already says why.
  if (entry.status === "none") return null;
  if (entry.status !== "ok") {
    return (
      <div className="flex items-start justify-between gap-3 px-5 py-4">
        <p className="text-[13px] leading-relaxed text-text-primary/60">
          {DOSSIER_STATUS_COPY[entry.status]}
        </p>
        <CloseButton elementId={elementId} />
      </div>
    );
  }

  return <RailPlayer dossier={entry.dossier} />;
}

function CloseButton({ elementId }: { elementId: number }) {
  const { toggle } = useFplSelection();
  return (
    <button
      type="button"
      onClick={() => toggle(elementId)}
      aria-label="Close player"
      className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-text-primary/10 bg-text-primary/[0.03] text-text-primary/60 transition-colors duration-150 hover:bg-text-primary/[0.08] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
    >
      <X aria-hidden="true" className="size-4" />
    </button>
  );
}

function RailPlayer({ dossier }: { dossier: FplPlayerDossier }) {
  const { row, player } = dossier;
  const fullName = row.player_name ?? row.web_name;
  const colour = row.team_colour ? lightenIfVisible(row.team_colour) : null;

  return (
    <div className="animate-fade-in motion-reduce:animate-none">
      {/* ── Who ── */}
      <header
        className="flex items-center gap-3 px-5 pb-3 pt-5"
        style={
          colour
            ? { background: `linear-gradient(180deg, ${colour}14, transparent)` }
            : undefined
        }
      >
        <span className="relative size-12 shrink-0 overflow-hidden rounded-full bg-text-primary/[0.05] text-[14px]">
          <FplPlayerPhoto
            fplCode={row.fpl_code}
            ourPhotoUrl={row.photo_url}
            positionShort={row.position_short}
          />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[18px] font-bold leading-tight tracking-tight text-text-primary">
            {fullName}
          </h2>
          <p className="mt-0.5 truncate font-mono text-[12px] tabular-nums text-text-primary/60">
            {row.position_short} · {row.club_short} · £{row.price.toFixed(1)}m
            {player.isCaptain && " · Captain"}
            {player.isViceCaptain && " · Vice"}
          </p>
        </div>
        <CloseButton elementId={row.fpl_element_id} />
      </header>

      {/* The facts chips draw their own `px-4`; nudged to the rail's 20px. */}
      <div className="px-1">
        <FplDossierSignals dossier={dossier} />
      </div>

      <div className="px-5 pb-5 pt-1">
        <FplRailStats dossier={dossier} />
        {row.slug && (
          <Link
            href={`/player/${row.slug}`}
            className="mt-3 inline-flex cursor-pointer font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55 transition-colors duration-150 hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
          >
            Full profile <span aria-hidden="true">&nbsp;→</span>
          </Link>
        )}
      </div>

      <RailReplacements
        elementId={row.fpl_element_id}
        name={row.web_name}
        position={row.position_short}
      />
    </div>
  );
}

// ─── Replacements: suggested in + the way to the full list ───────────────────

function RailReplacements({
  elementId,
  name,
  position,
}: {
  elementId: number;
  name: string;
  position: string;
}) {
  const searchParams = useSearchParams();
  const gameweek = parseGameweek(searchParams.get("gw"));
  const band = useAffordableBand(elementId, gameweek);
  const { replacementsRequested, requestReplacements } = useFplSelection();
  const plural = PLURAL[position] ?? "players";

  const ok = band !== null && band.state === "ok" ? band.data : null;

  return (
    <section
      aria-label={`Replacements for ${name}`}
      className="flex flex-col gap-3 border-t border-text-primary/[0.06] px-5 pb-5 pt-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-bold text-text-primary">Replacements</h3>
        <span className="text-[12px] text-text-primary/55">
          same position · {position}
        </span>
      </div>

      <div className="flex flex-col gap-2 rounded-[12px] border border-text-primary/[0.08] bg-text-primary/[0.02] p-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/75">
            Suggested in
          </span>
          {ok && (
            <span className="font-mono text-[11px] tabular-nums text-text-primary/50">
              budget £{ok.budget.toFixed(1)}m
            </span>
          )}
        </div>

        {band === null ? (
          <div aria-busy="true" className="grid grid-cols-5 gap-1 pt-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex flex-col items-center gap-1.5 animate-pulse motion-reduce:animate-none">
                <div className="size-[52px] rounded-full bg-text-primary/[0.06]" />
                <div className="h-2.5 w-10 rounded bg-text-primary/[0.05]" />
              </div>
            ))}
          </div>
        ) : ok ? (
          <FplSuggestedIn
            rows={ok.band.rows}
            outgoingElementId={elementId}
            position={position}
          />
        ) : (
          <p className="text-[12px] text-text-primary/60">
            {band.state === "unknown_player"
              ? "We don’t hold a profile for this player yet, so there is nothing to compare him with."
              : "We couldn’t load replacements just now. Choose him again in a moment."}
          </p>
        )}
      </div>

      {/* THE WAY TO THE FULL LIST. Until the workspace lands (Phase 4) it
          opens the replacement section below the page and scrolls to it, which
          is what the dossier's old button did — same gate, same `aria-controls`. */}
      <button
        type="button"
        onClick={requestReplacements}
        aria-controls="replacements"
        aria-expanded={replacementsRequested}
        className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-orange-200 bg-orange-50 px-4 py-3 text-left text-orange-500 transition-colors duration-150 hover:bg-orange-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none dark:border-orange-500/30 dark:bg-orange-500/[0.08] dark:hover:bg-orange-500/[0.14]"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-[14px] font-semibold">
            See all replacement options for {name}
          </span>
          <span className="font-mono text-[12px] tabular-nums text-orange-700/80 dark:text-orange-300/80">
            {ok ? `${ok.band.total} ${plural} in budget · ` : ""}
            compare, sort and filter
          </span>
        </span>
        <ArrowRight
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </button>
    </section>
  );
}

function RailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading player" className="animate-pulse px-5 py-5 motion-reduce:animate-none">
      <div className="flex items-center gap-3">
        <div className="size-12 rounded-full bg-text-primary/[0.06]" />
        <div className="flex-1">
          <div className="h-4 w-1/2 rounded bg-text-primary/[0.06]" />
          <div className="mt-2 h-3 w-1/3 rounded bg-text-primary/[0.04]" />
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <div className="h-3 w-1/2 rounded bg-text-primary/[0.06]" />
            <div className="mt-2 h-[120px] rounded bg-text-primary/[0.03]" />
          </div>
        ))}
      </div>
      <div className="mt-5 h-[150px] rounded-[12px] bg-text-primary/[0.03]" />
    </div>
  );
}
