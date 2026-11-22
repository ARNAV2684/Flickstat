"use client";

import { parseGameweek } from "@/lib/utils/fpl-replacements";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Flag,
  TrendingDown,
  MousePointerClick,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FplCandidate, FplPlayerDossier } from "@/lib/queries/fpl-team";
import { buyableInSuggestedOrder } from "@/lib/utils/fpl-suggest";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { DOSSIER_STATUS_COPY, useDossierEntry } from "../dossier/dossier-context";
import { FplH2hCard } from "../compare/fpl-h2h-card";
import { FplDossierSignals } from "../dossier/dossier-signals";
import { FplPlayerPhoto } from "../fpl-player-photo";
import type { FplDossierSuggestion } from "../fpl-squad-signals";
import { useAffordableBand } from "../replacements/affordable-cache";
import type { AffordableResult } from "../replacements/player-replace-api";
import { useFplSelection } from "../replacements/selection-context";
import { FplRailNextFive, FplRailStatTiles, RAIL_HEADING } from "./rail-stats";
import { FplSuggestedInBody } from "./suggested-in";

/**
 * The right-hand rail beside the pitch, from `lg` up.
 *
 * ONE COLUMN, THREE STATES, and the click on a pitch card is what moves it
 * between them:
 *
 *   nothing selected   "Pick a player" + a few of your fifteen worth
 *                      opening first (`dossierSuggestions`, decided on the
 *                      server — only ids and strings arrive here)
 *   selected           who he is, the facts worth knowing, four groups of
 *                      numbers, his next five, and "Suggested in"
 *   comparing          a head-to-head against one candidate, with him
 *                      previewed in the selected slot on the pitch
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
 *
 * IT FILLS WHATEVER HEIGHT IT IS GIVEN and scrolls inside itself past that.
 * The page gives it the pitch's height (`FplMatchPitchHeight`), so the panel's
 * bottom edge lines up with the bench's; the replacements footer sits on that
 * edge, and a head-to-head taller than the pitch scrolls within the border.
 * `@container` because the stat tiles pair up by the rail's width, not the
 * viewport's.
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
      className="@container flex h-full flex-col overflow-y-auto overscroll-contain rounded-[14px] border border-text-primary/[0.1] bg-text-primary/[0.015]"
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
    <div className="flex flex-1 flex-col px-5 pb-5 pt-6 animate-fade-in motion-reduce:animate-none">
      {/* CENTRED IN WHATEVER HEIGHT IS LEFT. The rail is stretched to the
          pitch's height, so content stacked from the top left most of the panel
          empty under it. `flex-1` + `justify-center` sits the prompt and the
          suggestions in the middle as one group, with the bank pinned to the
          bottom edge below them (its `mt-auto` is unchanged). */}
      <div className="flex flex-1 flex-col justify-center gap-8 py-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <GhostCards />
          <h2 className="mt-2 text-[19px] font-bold tracking-tight text-text-primary">
            Pick a player
          </h2>
          <p className="max-w-[290px] text-[13px] leading-relaxed text-text-primary/60">
            Tap anyone on the pitch or bench to see his numbers, his next
            fixtures and who could replace him.
          </p>
        </div>
  
        {suggestions.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="font-mono text-[14px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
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
                      <SuggestionAvatar suggestion={s} colour={colour} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-1.5">
                          <span className="truncate text-[13px] font-semibold text-text-primary/90">
                            {s.name}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-bold uppercase tracking-[1px] text-text-primary/45">
                            {s.clubShort}
                          </span>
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
      </div>

      <p className="mt-auto border-t border-text-primary/[0.06] pt-3 font-mono text-[12px] tabular-nums text-text-primary/60">
        Bank £{bank.toFixed(1)}m
      </p>
    </div>
  );
}

/**
 * A "worth a look" row's face, with the reason stamped on it.
 *
 * A FACE, NOT A CLUB CODE IN A DISC. Three letters on a tinted circle said
 * the club twice (the wash already does) and never said who. The photo
 * answers "which one" before the name is read.
 *
 * CROPPED TO THE FACE SO IT DOES NOT ECHO THE PITCH. The cards on the left
 * show head and shoulders on a rectangle; the same framing at 44px beside
 * them reads as a sixteenth card. Scaled up from the top, it becomes a
 * portrait instead: the round, face-only avatar the rest of this rail
 * already uses ("Suggested in", the selected header).
 *
 * THE BADGE IS THE REASON, AS A GLYPH, in the colour the detail line below
 * already uses for it. So the three rows can be scanned by why they are there
 * without reading a word. Decorative: the button's label carries the reason.
 */
const REASON_BADGE: Record<
  FplDossierSuggestion["reason"],
  { Icon: typeof Flag; fill: string }
> = {
  Flagged: { Icon: Flag, fill: "bg-result-draw text-greys-950" },
  Fixtures: { Icon: CalendarDays, fill: "bg-greys-600 text-greys-50" },
  Selling: { Icon: TrendingDown, fill: "bg-result-loss text-greys-950" },
  Form: { Icon: Activity, fill: "bg-result-loss text-greys-950" },
};

function SuggestionAvatar({
  suggestion: s,
  colour,
}: {
  suggestion: FplDossierSuggestion;
  colour: string | null;
}) {
  const { Icon, fill } = REASON_BADGE[s.reason];
  return (
    <span aria-hidden="true" className="relative shrink-0">
      <span
        className="relative block size-11 overflow-hidden rounded-full bg-text-primary/[0.06] text-[13px] ring-1 ring-text-primary/[0.1]"
        style={
          colour
            ? { background: `linear-gradient(180deg, ${colour}66, ${colour}1a)` }
            : undefined
        }
      >
        {/* The face crop. `fill` images size to this box, so scaling the box
            from just above the head zooms in on the face; the circle above
            clips the shoulders away. */}
        <span className="absolute inset-0 origin-[50%_12%] scale-[1.45]">
          <FplPlayerPhoto
            fplCode={s.fplCode}
            ourPhotoUrl={s.photoUrl}
            positionShort={s.positionShort}
          />
        </span>
      </span>
      <span
        className={`absolute -bottom-0.5 -right-1 flex size-[18px] items-center justify-center rounded-full ring-2 ring-bg-primary ${fill}`}
      >
        <Icon className="size-[11px]" strokeWidth={2.5} />
      </span>
    </span>
  );
}

/**
 * The empty state's picture: three pitch cards, drawn in the cards' own
 * language, with the front one waiting to be picked.
 *
 * A CARD, NOT A GENERIC "USER" ICON, because the instruction is "tap a card"
 * and this is a small copy of one: club-wash top, photo slot, name bar and a
 * three-cell fixture strip in the result tints `fpl-fixture-pill` uses. The
 * reader recognises the thing to tap before they read a word.
 *
 * THE FRONT CARD WEARS THE SELECTION LOOK — dashed orange, like the preview
 * slot on the pitch — and the pointer carries the panel's one piece of motion:
 * a slow ping. Off under `prefers-reduced-motion`, where the still pointer says
 * the same thing.
 *
 * Decorative throughout: the heading and copy beside it carry the meaning.
 */
function GhostCards() {
  return (
    <div aria-hidden="true" className="relative h-[118px] w-[150px]">
      {/* Soft orange glow behind the stack, so it reads as lit, not pasted. */}
      <div className="absolute inset-x-2 top-3 bottom-0 rounded-full bg-orange-500/[0.10] blur-2xl" />

      {/* The two behind: tilted, quiet, and the same shape as the front one. */}
      <GhostCard className="left-[14px] top-[16px] -rotate-[9deg] opacity-60" />
      <GhostCard className="right-[14px] top-[16px] rotate-[9deg] opacity-60" />

      {/* The one waiting to be picked. */}
      <div className="absolute left-1/2 top-0 h-[100px] w-[74px] -translate-x-1/2 overflow-hidden rounded-[10px] border-[1.5px] border-dashed border-orange-500/70 bg-bg-card shadow-lg shadow-greys-950/30">
        <div className="flex h-[52px] items-end justify-center bg-gradient-to-b from-orange-500/25 to-transparent">
          <UserRound className="mb-1 size-7 text-orange-500/80" strokeWidth={1.6} />
        </div>
        <div className="mx-auto mt-2 h-[6px] w-[44px] rounded-full bg-text-primary/20" />
        <div className="absolute inset-x-0 bottom-0 flex gap-px">
          <span className="h-[14px] flex-1 bg-result-win/30" />
          <span className="h-[14px] flex-1 bg-result-draw/30" />
          <span className="h-[14px] flex-1 bg-result-loss/30" />
        </div>
      </div>

      {/* The pointer: where the tap lands. */}
      <span className="absolute bottom-[6px] right-[34px] flex size-7 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-orange-500/30 [animation-duration:2.2s] motion-reduce:hidden" />
        <span className="relative flex size-7 items-center justify-center rounded-full bg-orange-500 text-greys-950 ring-[3px] ring-bg-card">
          <MousePointerClick className="size-4" strokeWidth={2.2} />
        </span>
      </span>
    </div>
  );
}

function GhostCard({ className }: { className: string }) {
  return (
    <div
      className={`absolute h-[86px] w-[62px] overflow-hidden rounded-[9px] border border-text-primary/[0.12] bg-text-primary/[0.04] ${className}`}
    >
      <div className="h-[44px] bg-gradient-to-b from-text-primary/[0.08] to-transparent" />
      <div className="mx-auto mt-1.5 h-[5px] w-[34px] rounded-full bg-text-primary/[0.12]" />
      <div className="absolute inset-x-0 bottom-0 h-[11px] bg-text-primary/[0.06]" />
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
      className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-primary/70 transition-colors duration-150 hover:bg-text-primary/[0.08] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
    >
      <X aria-hidden="true" className="size-5" strokeWidth={2} />
    </button>
  );
}

function RailPlayer({ dossier }: { dossier: FplPlayerDossier }) {
  const { row, player } = dossier;
  const fullName = row.player_name ?? row.web_name;
  const colour = row.team_colour ? lightenIfVisible(row.team_colour) : null;

  // THE BAND IS READ HERE, ONCE, because both bodies below need it: the
  // replacements view for "Suggested in", the compare view for the baseline
  // row, the budget and the list "Next candidate" walks. Same shared cache
  // and key as the replacements section, so it is never a second request.
  const searchParams = useSearchParams();
  const urlGameweek = parseGameweek(searchParams.get("gw"));
  const band = useAffordableBand(row.fpl_element_id, urlGameweek);
  const ok = band !== null && band.state === "ok" ? band.data : null;

  const { compare, setCompare } = useFplSelection();
  // Set on the way back from a comparison — see `RailReplacements`.
  const [returnFocus, setReturnFocus] = useState(false);

  // KEEP THE COMPARED ROW HONEST WHEN THE BAND CHANGES UNDER IT. A gameweek
  // switch brings a new band: swap in his row from it (fresh fixtures, fresh
  // points) or, if he is no longer in it, close the comparison rather than
  // describe him with another week's numbers.
  //
  // CLEARED ONLY WHEN THE BAND CHANGED, never just because he is not in it:
  // the workspace compares over-budget players from the stretch band, which
  // this (affordable) band never holds, and this rail stays mounted behind
  // the workspace. `lastOk` is the last band actually held — the loading gap
  // in between (null) does not count as a change.
  const lastOk = useRef(ok);
  useEffect(() => {
    if (!ok) return;
    const bandChanged = lastOk.current !== null && lastOk.current !== ok;
    lastOk.current = ok;
    if (!compare) return;
    const fresh = ok.band.rows.find(
      (r) => r.fpl_element_id === compare.fpl_element_id,
    );
    if (fresh && fresh !== compare) setCompare(fresh);
    else if (!fresh && bandChanged) setCompare(null);
  }, [ok, compare, setCompare]);

  const back = useCallback(() => {
    setReturnFocus(true);
    setCompare(null);
  }, [setCompare]);
  const headingFocused = useCallback(() => setReturnFocus(false), []);

  const baseline = ok?.outgoingRow ?? null;

  return (
    <div className="flex flex-1 flex-col animate-fade-in motion-reduce:animate-none">
      {/* ── Who, and the facts worth knowing ── */}
      <header className="flex flex-col gap-4 px-5 pb-5 pt-5">
        <div className="flex items-center gap-4">
          <span
            className="relative size-14 shrink-0 overflow-hidden rounded-full bg-text-primary/[0.06] text-[15px]"
            style={colour ? { background: `${colour}33` } : undefined}
          >
            <FplPlayerPhoto
              fplCode={row.fpl_code}
              ourPhotoUrl={row.photo_url}
              positionShort={row.position_short}
            />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[22px] font-bold leading-tight tracking-tight text-text-primary">
              {fullName}
            </h2>
            <p className="mt-1 truncate font-mono text-[13px] tabular-nums text-text-primary/65">
              {row.position_short} · {row.club_short} · £{row.price.toFixed(1)}m
              {player.isCaptain && " · Captain"}
              {player.isViceCaptain && " · Vice"}
            </p>
          </div>
          <CloseButton elementId={row.fpl_element_id} />
        </div>

        {!compare && <FplDossierSignals dossier={dossier} variant="pills" />}
      </header>

      {compare && ok && baseline ? (
        <RailCompare
          outgoing={baseline}
          candidate={compare}
          budget={ok.budget}
          rows={ok.band.rows}
          ownerName={row.web_name}
          onBack={back}
          onPick={setCompare}
        />
      ) : (
        <>
          <section
            aria-label="Season numbers"
            className="border-t border-text-primary/[0.08] px-5 py-5"
          >
            <FplRailStatTiles dossier={dossier} />
          </section>

          <section
            aria-label="Next five fixtures"
            className="border-t border-text-primary/[0.08] px-5 py-5"
          >
            <FplRailNextFive dossier={dossier} />
          </section>

          <RailReplacements
            elementId={row.fpl_element_id}
            name={row.web_name}
            position={row.position_short}
            slug={row.slug}
            band={band}
            onCompare={setCompare}
            focusHeading={returnFocus}
            onHeadingFocused={headingFocused}
          />
        </>
      )}
    </div>
  );
}

// ─── Compare: one candidate head-to-head ─────────────────────────────────────

/**
 * The rail's third state: back, the card, and a line saying what the pitch now
 * shows. That line is a polite live region, so a screen reader hears the swap
 * a sighted reader sees on the pitch.
 *
 * "NEXT CANDIDATE" WALKS THE FULL LIST, not just the five avatars: the band in
 * its default "Suggested" order, minus anyone who cannot be bought (ruled out,
 * or a fourth from one club). The same order the full table opens in, so the
 * two never disagree about who comes next.
 *
 * ESCAPE GOES BACK. An open term note takes Escape first (its listener runs in
 * the capture phase and stops it), so one press closes one thing.
 */
function RailCompare({
  outgoing,
  candidate,
  budget,
  rows,
  ownerName,
  onBack,
  onPick,
}: {
  outgoing: FplCandidate;
  candidate: FplCandidate;
  budget: number;
  rows: FplCandidate[];
  ownerName: string;
  onBack: () => void;
  onPick: (candidate: FplCandidate) => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  const walk = useMemo(
    () => buyableInSuggestedOrder(rows, outgoing.fpl_element_id),
    [rows, outgoing.fpl_element_id],
  );
  const index = walk.findIndex(
    (r) => r.fpl_element_id === candidate.fpl_element_id,
  );
  const next =
    walk.length > 1 ? walk[(index + 1 + walk.length) % walk.length] : null;

  // Focus the card when it opens and on every "Next", so a keyboard or screen
  // reader user lands on what changed.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [candidate.fpl_element_id]);

  // NOT WHILE THE WORKSPACE IS OPEN. The rail stays mounted (hidden) behind
  // it, and the workspace owns Escape then — see `FplTeamViews`.
  const { workspaceOpen } = useFplSelection();
  useEffect(() => {
    if (workspaceOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      onBack();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack, workspaceOpen]);

  return (
    <section
      aria-label={`${ownerName} against ${candidate.web_name}`}
      className="flex flex-col gap-3 border-t border-text-primary/[0.06] px-5 pb-5 pt-4 animate-fade-in motion-reduce:animate-none"
    >
      <button
        type="button"
        onClick={onBack}
        className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-[8px] font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/60 transition-colors duration-150 hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
      >
        <ArrowLeft aria-hidden="true" className="size-3.5" />
        Replacements
        <kbd className="ml-1 rounded-[4px] border border-text-primary/15 px-1 font-mono text-[11px] font-bold normal-case tracking-normal text-text-primary/50">
          Esc
        </kbd>
      </button>

      <FplH2hCard
        outgoing={outgoing}
        candidate={candidate}
        budget={budget}
        headingRef={headingRef}
        onNext={next ? () => onPick(next) : undefined}
        position={
          index >= 0 ? { index: index + 1, total: walk.length } : undefined
        }
      />

      <p
        aria-live="polite"
        className="flex items-start gap-2 text-[12px] leading-snug text-text-primary/60"
      >
        <span
          aria-hidden="true"
          className="mt-[3px] size-2.5 shrink-0 rounded-[3px] border border-dashed border-result-win"
        />
        <span>
          The pitch shows {candidate.web_name} in {ownerName}’s slot as a
          preview. Nothing changes on FPL.
        </span>
      </p>
    </section>
  );
}

// ─── Replacements: suggested in + the way to the full list ───────────────────

/**
 * Two blocks: "Suggested in" straight on the panel, then a footer — the full
 * list's button and the profile link — pinned to the rail's bottom edge
 * (`mt-auto`), so it lines up with the bottom of the bench beside it however
 * much room the numbers above took.
 */
function RailReplacements({
  elementId,
  name,
  position,
  slug,
  band,
  onCompare,
  focusHeading,
  onHeadingFocused,
}: {
  elementId: number;
  name: string;
  position: string;
  /** His profile page, when we hold one. */
  slug: string | null;
  /** The affordable band, or null while it loads. Read by `RailPlayer`. */
  band: AffordableResult | null;
  onCompare: (candidate: FplCandidate) => void;
  /**
   * Coming back from a comparison: put focus on this section's heading, so a
   * keyboard user is not dropped at the top of the document. The heading, not
   * the avatar they came from — focusing an avatar previews him on the pitch,
   * which would greet a mouse user with a preview they did not point at.
   */
  focusHeading: boolean;
  onHeadingFocused: () => void;
}) {
  const { openWorkspace } = useFplSelection();
  const plural = PLURAL[position] ?? "players";
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!focusHeading) return;
    headingRef.current?.focus();
    onHeadingFocused();
  }, [focusHeading, onHeadingFocused]);

  const ok = band !== null && band.state === "ok" ? band.data : null;

  return (
    <>
      <section
        aria-label={`Suggested replacements for ${name}`}
        className="flex flex-col gap-3 border-t border-text-primary/[0.08] px-5 pb-5 pt-5"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h3
            ref={headingRef}
            tabIndex={-1}
            className={`${RAIL_HEADING} focus:outline-none`}
          >
            Suggested in
          </h3>
          {ok && (
            <span className="font-mono text-[14px] font-semibold tabular-nums text-text-primary/80">
              budget £{ok.budget.toFixed(1)}m
            </span>
          )}
        </div>

        <FplSuggestedInBody
          band={band}
          elementId={elementId}
          position={position}
          onCompare={onCompare}
          size="lg"
        />
      </section>

      <footer className="mt-auto flex flex-col items-start gap-3 border-t border-text-primary/[0.08] px-5 pb-5 pt-5">
        {/* THE WAY TO THE FULL LIST: the replacements workspace, in place of
            the team view. Focus comes back here when it closes. */}
        <button
          type="button"
          onClick={openWorkspace}
          aria-label={`See all replacement options for ${name}${
            ok ? `, ${ok.band.total} ${plural} in budget` : ""
          }`}
          className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] bg-orange-500 px-4 py-3.5 text-left text-greys-950 transition-colors duration-150 hover:bg-orange-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-[15px] font-bold">
              See all replacement options
            </span>
            <span className="truncate text-[13px] text-greys-950/80">
              {ok ? `${ok.band.total} ${plural} in budget · ` : ""}
              compare, sort and filter
            </span>
          </span>
          <ChevronRight
            aria-hidden="true"
            className="size-5 shrink-0 transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
            strokeWidth={2.25}
          />
        </button>

        {slug && (
          <Link
            href={`/player/${slug}`}
            className="cursor-pointer text-[14px] font-semibold text-text-primary/75 underline decoration-text-primary/35 underline-offset-4 transition-colors duration-150 hover:text-orange-500 hover:decoration-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
          >
            Full profile
          </Link>
        )}
      </footer>
    </>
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
