"use client";

import Link from "next/link";
import type { FplPlayerDossier } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { FplPlayerPhoto } from "../fpl-player-photo";
import { useFplSelection } from "../replacements/selection-context";
import { DOSSIER_STATUS_COPY, useDossierEntry } from "./dossier-context";
import { FplDossierSection } from "./dossier-section";
import { FplDossierSignals } from "./dossier-signals";
import { FplDossierSlots } from "./dossier-slots";
import { FplDossierWhere } from "./dossier-where";
import { dossierLayout } from "./metrics";
import { FplSeeReplacementsButton } from "./see-replacements-button";

/**
 * About the player: everything the game publishes about one of your fifteen.
 *
 * A PURE READER OF TWO CONTEXTS. Which player is selected comes from
 * `FplSelectionProvider`; what we know about him comes from
 * `FplDossierProvider`. Both are mounted above the page's `<Suspense>`
 * boundary and this panel renders inside it, so a `?gw=` step unmounts and
 * remounts this component without losing either — see the docblock on
 * `dossier-context.tsx` for why that is the only arrangement that works.
 *
 * THE GAMEWEEK ARRIVES AS A SERVER PROP RATHER THAN FROM `useSearchParams`,
 * and that is load-bearing in two ways. It is `squad.gameweek.id` — the
 * RESOLVED gameweek, already clamped — so the dossier always describes the
 * same week as the pitch beside it, including when the URL says `?gw=99`. And
 * it keeps `useSearchParams` out of this subtree entirely: that hook must sit
 * inside a Suspense boundary or the route cannot be prerendered, which would
 * have forced a boundary around the provider that is deliberately outside one.
 *
 * THE SKELETON PAINTS ON THE FIRST RENDER AFTER A CLICK, not from an effect.
 * `request` is called in an effect and effects run after paint, so the render
 * in which a selection first appears finds nothing in the cache — `null` from
 * `get` is therefore treated as loading rather than as "nothing to show". Get
 * that backwards and the click visibly does nothing for a frame, which is the
 * bug `FplReplacementsSection` documents at length.
 *
 * THE PROFILE LINK LIVES IN THE HEADER, because on this page a click on a
 * player card SELECTS rather than navigating (`interaction="select"`, see
 * §0.2 of FPL_REPLACEMENT_SUGGESTIONS_PLAN.md). A reader who wants his full
 * profile needs somewhere deliberate to go, and this panel is the first place
 * they will look.
 */
export function FplPlayerDossierPanel({ gameweek }: { gameweek: number }) {
  const { selectedElementId } = useFplSelection();
  // THE REQUEST EFFECT AND THE CACHE READ MOVED TO `useDossierEntry`, shared
  // with the mobile sheet. Nothing about the sequence changed — see that hook
  // for why `null` here still has to mean "waiting" rather than "nothing".
  const entry = useDossierEntry(selectedElementId, gameweek);

  if (selectedElementId === null) return null;

  // Null = never asked, which on the first render after a click is exactly the
  // same situation as "asked, waiting". See the docblock.
  if (entry === null || entry.status === "loading") {
    return <FplDossierSkeleton />;
  }

  // Not one of the fifteen, or no manager linked. Both are already said by the
  // page around this column; repeating them here would say it twice.
  if (entry.status === "none") return null;

  if (entry.status !== "ok") {
    return (
      <Shell>
        {/* The words live beside the statuses they describe, so this panel and
            the mobile sheet cannot end up apologising differently for the same
            failure. */}
        <p className="px-4 py-3.5 text-body-medium text-text-primary/50">
          {DOSSIER_STATUS_COPY[entry.status]}
        </p>
      </Shell>
    );
  }

  return <Dossier dossier={entry.dossier} />;
}

/**
 * The panel's box, shared by the two failure states and the real thing.
 *
 * `@container`, AND EVERY GRID INSIDE SIZES AGAINST IT RATHER THAN THE
 * VIEWPORT. This column takes the whole page minus the pitch, and the pitch's
 * width is decided by viewport HEIGHT — so this panel gets WIDER as the window
 * gets SHORTER at a fixed width, and a viewport breakpoint choosing the column
 * count cannot see that at all. The pitch next door declares `@container` for
 * the same reason and its cards size in `cqw` off it.
 *
 * The ladder is 1 → 2 → 3 → 5 across for the spine and 2 → 3 → 4 → 6 for the
 * slot cards, so the panel gets SHORTER as it gets wider. That is the point:
 * it sits beside a pitch roughly 800px tall, and every row it sheds is a row
 * of dead space on the other side of the page.
 */
function Shell({
  children,
  label = "About the player",
}: {
  children: React.ReactNode;
  label?: string;
}) {
  return (
    <section
      aria-label={label}
      className="@container mb-4 overflow-hidden rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015]"
    >
      {children}
    </section>
  );
}

/**
 * The dossier itself, without the panel's data plumbing — exported so the
 * signed-out /fantasy carousel can preview it with real data.
 *
 * `showReplacements` defaults to true, which is exactly the panel's behaviour.
 * The preview turns it off because `FplSeeReplacementsButton` reads the team
 * page's selection context, which does not exist anywhere else and would throw.
 */
export function FplDossierBody({
  dossier,
  showReplacements = true,
  showProfileLink = true,
  children,
}: {
  dossier: FplPlayerDossier;
  showReplacements?: boolean;
  /** Off on the player page itself, where "Profile" would link to the page
   *  the reader is already on. */
  showProfileLink?: boolean;
  /** Extra sections, drawn inside the same card after the position block:
   *  the player page adds its gameweek form chart here. */
  children?: React.ReactNode;
}) {
  return (
    <Dossier dossier={dossier} showReplacements={showReplacements} showProfileLink={showProfileLink}>
      {children}
    </Dossier>
  );
}

function Dossier({
  dossier,
  showReplacements = true,
  showProfileLink = true,
  children,
}: {
  dossier: FplPlayerDossier;
  showReplacements?: boolean;
  showProfileLink?: boolean;
  children?: React.ReactNode;
}) {
  const { row, player } = dossier;
  const fullName = row.player_name ?? row.web_name;
  const { spine, block } = dossierLayout(row.position_short);

  // The club wash, as everywhere else in this area: lifted first, because four
  // clubs ship `#FFFFFF` as their brand hex and it is invisible on this
  // background. Null for a club our `teams` bridge has not caught up with.
  const colour = row.team_colour ? lightenIfVisible(row.team_colour) : null;

  return (
    <Shell label={`About ${fullName}`}>
      {/* ── Who ── */}
      <header
        className="flex items-center gap-3 border-b border-text-primary/[0.06] px-4 py-3"
        style={
          colour
            ? { background: `linear-gradient(180deg, ${colour}14, transparent)` }
            : undefined
        }
      >
        <span className="relative size-11 shrink-0 overflow-hidden rounded-full bg-text-primary/[0.04] text-body-medium">
          <FplPlayerPhoto
            fplCode={row.fpl_code}
            ourPhotoUrl={row.photo_url}
            positionShort={row.position_short}
          />
        </span>

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-title-xs text-text-primary">
            {fullName}
          </h2>
          <p className="mt-0.5 text-eyebrow text-text-primary/40">
            {row.position_short} · {row.club_short} · £{row.price.toFixed(1)}m
            {/* Captaincy is the one thing only the PICK knows — it is not on
                the candidate row, which is why the dossier carries both. */}
            {player.isCaptain && " · C"}
            {player.isViceCaptain && " · V"}
          </p>
        </div>

        {showProfileLink && row.slug && (
          <Link
            href={`/player/${row.slug}`}
            className="shrink-0 cursor-pointer text-eyebrow text-text-primary/45 transition-colors duration-150 hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
          >
            Profile <span aria-hidden="true">→</span>
          </Link>
        )}
      </header>

      <FplDossierSignals dossier={dossier} />

      {/* ── The spine ──
          TWO COLUMNS, AND THAT IS THE WHOLE REASON THE SECTIONS STOPPED BEING
          COLLAPSIBLE. Five blocks of four-to-five rows is twenty-five rows
          stacked; paired up it is thirteen, which fits without folding.

          THE BREAKPOINTS ARE THE PANEL'S WIDTH, NOT THE VIEWPORT'S — see the
          `@container` note on `Shell`. A spine row is a mono micro-label and a
          tabular figure: "Mins / start" against "2,340" needs about 172px
          before the cell's own 32px of padding, so a second column needs ~408px
          of panel and a third needs ~640px. 420 and 680 are those numbers with
          a little air.

          ONE COLUMN ON A PHONE IS THE CORRECT ANSWER, not a fallback. The
          panel is full width there, which is 358px on a 390px handset —
          genuinely too narrow for two, and forcing them just wraps the longest
          labels.

          FIVE ACROSS IS THE TOP OF THE LADDER, and it is the shape the
          wireframe drew: the spine is exactly five sections, so past ~1040px
          they all sit in ONE row and the whole spine costs a single section's
          height. That is most of what filling the track buys back.

          `Next five` spans two while there is an odd one out, which fills the
          last row at both two and three columns — 2+2+1(spanning) and
          3+1+1(spanning) — and stops spanning at five, where there is no
          remainder to fill. It is also the section that most wants width: the
          fixture pills need about 164px unbroken to draw five opponents
          without wrapping mid-run. */}
      <div className="grid grid-cols-1 @[420px]:grid-cols-2 @[680px]:grid-cols-3 @[1040px]:grid-cols-5">
        {spine.map((section, i) => (
          <div
            key={section.key}
            className={
              i === spine.length - 1 && spine.length % 2 === 1
                ? "@[420px]:col-span-2 @[1040px]:col-span-1"
                : "min-w-0"
            }
          >
            <FplDossierSection section={section} dossier={dossier} />
          </div>
        ))}
      </div>

      {/* ── Where he plays ──
          Null until the channel query exists, and permanently null for
          goalkeepers. See the docblock on `FplDossierWhere` for why a keeper
          has no honest version of this. */}
      <FplDossierWhere zone={null} playerName={row.web_name} />

      {/* ── The position block ── */}
      {block && (
        <FplDossierSlots
          section={block}
          dossier={dossier}
          position={row.position_short}
        />
      )}

      {/* THE ONLY THING ON THIS PAGE THAT LOADS THE REPLACEMENT TABLE.
          Everything above it came from one cached read; the table costs a
          squad merge and two band queries, so it waits to be asked for. See
          the button, and `FplSelectionProvider` for the flag it sets. */}
      {children}

      {showReplacements && <FplSeeReplacementsButton playerName={row.web_name} />}
    </Shell>
  );
}

/**
 * Reserves the panel's shape while it loads.
 *
 * IT TRACKS THE GRID NOW, NOT THE OLD STACK. The point of this component is
 * that the gameweek panel below does not jump up and back down as the dossier
 * lands, which only works while the placeholder is roughly the height of the
 * thing replacing it. Two-column spine and a slot grid are a much SHORTER
 * panel than five stacked sections were, so the old five-full-width-blocks
 * skeleton would now overshoot by a few hundred pixels and produce exactly the
 * jump it exists to prevent — in the other direction.
 *
 * It still cannot be exact: the spine is always five blocks, but the position
 * block runs seven to fourteen slots and nobody knows which until the row
 * arrives. Three rows of three is the middle of that range.
 */
function FplDossierSkeleton() {
  return (
    <Shell label="Loading player stats">
      {/* `aria-busy`, because the pulse is the only other thing saying so and
          it is purely visual — and under `prefers-reduced-motion` it does not
          even pulse. Without this a screen reader announces a box labelled
          "Loading player stats" with no content and no indication that content
          is coming. */}
      <div aria-busy="true" className="animate-pulse motion-reduce:animate-none">
        <div className="flex items-center gap-3 border-b border-text-primary/[0.06] px-4 py-3">
          <div className="size-11 shrink-0 rounded-full bg-text-primary/[0.05]" />
          <div className="min-w-0 flex-1">
            <div className="h-[15px] w-[45%] rounded bg-text-primary/[0.05]" />
            <div className="mt-1.5 h-[10px] w-[30%] rounded bg-text-primary/[0.04]" />
          </div>
        </div>

        {/* Two signal chips. */}
        <div className="flex flex-col gap-1.5 px-4 py-3">
          <div className="h-[30px] rounded-[8px] bg-text-primary/[0.03]" />
          <div className="h-[30px] w-[70%] rounded-[8px] bg-text-primary/[0.03]" />
        </div>

        {/* The spine: two columns, three rows, the last one spanning. */}
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 px-4 pb-3 @[420px]:grid-cols-2 @[680px]:grid-cols-3 @[1040px]:grid-cols-5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="border-t border-text-primary/[0.06] pt-3">
              <div className="h-[10px] w-[45%] rounded bg-text-primary/[0.05]" />
              <div className="mt-2.5 h-[84px] rounded bg-text-primary/[0.02]" />
            </div>
          ))}
          <div className="border-t border-text-primary/[0.06] pt-3 @[420px]:col-span-2 @[1040px]:col-span-1">
            <div className="h-[10px] w-[22%] rounded bg-text-primary/[0.05]" />
            <div className="mt-2.5 h-[44px] rounded bg-text-primary/[0.02]" />
          </div>
        </div>

        {/* The position block: nine slots, the middle of the seven-to-fourteen
            range the registry actually produces. */}
        <div className="border-t border-text-primary/[0.06] px-4 pb-4 pt-3">
          <div className="h-[10px] w-[34%] rounded bg-text-primary/[0.05]" />
          <div className="mt-3 grid grid-cols-2 gap-1.5 @[420px]:grid-cols-3 @[680px]:grid-cols-4 @[1040px]:grid-cols-6">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="h-[52px] rounded-[10px] bg-text-primary/[0.02]" />
            ))}
          </div>
        </div>
      </div>
    </Shell>
  );
}
