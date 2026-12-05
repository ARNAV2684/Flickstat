import { difficultyStyle } from "@/components/fantasy/fpl-fixture-pill";
import type { FplPillFixture } from "@/lib/utils/fpl-fixtures";
import { meanDifficulty } from "@/lib/utils/fpl-stats";
import { SectionLabel } from "./fpl-section-label";
import { StatTip, TermTip } from "./fpl-stat-tip";

/**
 * The next five, as tiles a thumb can read.
 *
 * NOT `FplFixturePill`. That strip is built for a pitch card and a table cell,
 * where FPL's case convention (ARS home, ars away) is the only way five
 * opponents fit in 160px. Here there is a full row to spend, so venue is said
 * in a letter, the gameweek is printed, and the opponent is always uppercase —
 * a reader who has never played FPL should not have to decode capitalisation.
 *
 * The WASH is still FPL's own difficulty, through the same `difficultyStyle`
 * the pill uses, so a fixture is the same colour on every surface of the site.
 */
export function FplFixtureRun({ fixtures }: { fixtures: FplPillFixture[] }) {
  // No fixtures means the club did not resolve, not that it has no games.
  if (fixtures.length === 0) return null;
  const run = meanDifficulty(fixtures);

  return (
    <section aria-label="Upcoming fixtures" className="min-w-0">
      <SectionLabel
        aside={
          run == null ? null : (
            <TermTip
              tip={{
                term: "Average difficulty",
                body: "The mean of FPL's 1–5 difficulty ratings across these fixtures. Around 3 is an ordinary run; 2.5 or lower is kind, 3.5 or higher is hard.",
              }}
            >
              Avg difficulty {run.toFixed(1)}
            </TermTip>
          )
        }
      >
        Next {fixtures.length}
      </SectionLabel>
      <ol
        className="mt-2 grid list-none gap-1.5 p-0"
        style={{ gridTemplateColumns: `repeat(${fixtures.length}, minmax(0, 1fr))` }}
      >
        {fixtures.map((f, i) => {
          const blank = f.opponentShort === null;
          const text = blank
            ? `Gameweek ${f.eventId}: no fixture`
            : `Gameweek ${f.eventId}: ${f.isHome ? "home to" : "away at"} ${f.opponentShort!.toUpperCase()}${
                f.difficulty == null ? "" : `, difficulty ${f.difficulty} of 5`
              }`;
          const opp = blank ? null : f.opponentShort!.toUpperCase();
          return (
            <StatTip
              as="li"
              key={`${f.eventId}-${f.opponentShort ?? "blank"}-${i}`}
              tip={{
                term: blank ? `Gameweek ${f.eventId}` : `GW${f.eventId} · ${opp} (${f.isHome ? "H" : "A"})`,
                body: blank
                  ? "His club has no fixture this gameweek, so he cannot score."
                  : `${f.isHome ? "At home to" : "Away at"} ${opp}.${
                      f.difficulty == null
                        ? ""
                        : ` FPL rates it ${f.difficulty} of 5 — 1 is the easiest fixture, 5 the hardest — and the tile's colour is that rating.`
                    }`,
              }}
              className={`flex h-[54px] flex-col items-center justify-center rounded-[var(--radius-badge)] ${difficultyStyle(f.difficulty)}`}
            >
              <span aria-hidden="true" className="font-mono text-[11px] font-semibold leading-none opacity-70">
                GW{f.eventId}
              </span>
              <span aria-hidden="true" className="mt-1 font-mono text-[15px] font-bold leading-none tracking-[0.02em]">
                {blank ? "—" : opp}
              </span>
              <span aria-hidden="true" className="mt-1 font-mono text-[11px] font-semibold leading-none opacity-70">
                {blank ? "Blank" : f.isHome ? "H" : "A"}
              </span>
              <span className="sr-only">{text}</span>
            </StatTip>
          );
        })}
      </ol>
    </section>
  );
}
