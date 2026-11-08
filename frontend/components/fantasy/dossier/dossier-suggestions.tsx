"use client";

import { ArrowRight } from "lucide-react";
import { useFplSelection } from "../replacements/selection-context";
import type { FplDossierSuggestion } from "../fpl-squad-signals";

/**
 * The dossier column's empty state: up to three of your fifteen worth opening
 * first, each with a one-word reason.
 *
 * WHY IT EXISTS. With nothing selected the column used to open straight onto
 * the gameweek numbers, and nothing said that a card on the pitch opens a
 * player — or which one to start with. This answers both at once, and goes
 * away the moment a player is selected, because then the dossier is the answer.
 *
 * THE PICKS ARE MADE ON THE SERVER by `dossierSuggestions`, from the same
 * definition of "flagged" the pitch badges and the deadline strip use, so the
 * three can never disagree. This component is handed ids, names and strings
 * only — the squad never reaches the bundle.
 *
 * DESKTOP ONLY. `FplDossierColumn` mounts it inside its `lg:contents` wrapper.
 * Below `lg` the brief is "header, then nothing but the squad", and the dossier
 * is a sheet over the page rather than a column, so there is no empty column
 * for this to fill.
 *
 * RENDERS NOTHING WHEN THERE IS NOTHING TO SAY. A squad with no flag, no tough
 * run and nobody being sold gets no box — an empty "Start with" would teach the
 * reader to skip the space.
 */
export function FplDossierSuggestions({
  suggestions,
}: {
  suggestions: FplDossierSuggestion[];
}) {
  const { selectedElementId, toggle } = useFplSelection();
  if (selectedElementId !== null || suggestions.length === 0) return null;

  return (
    <section
      aria-label="Players worth a look"
      className="mb-4 rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3"
    >
      <p className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
        Start with
      </p>
      <ul className="mt-2.5 flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <li key={s.elementId}>
            <button
              type="button"
              onClick={() => toggle(s.elementId)}
              title={s.detail}
              aria-label={`${s.name}. ${s.reason}: ${s.detail}`}
              className="group inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[10px] border border-text-primary/[0.08] bg-text-primary/[0.02] px-3 text-[14px] font-semibold text-text-primary/90 transition-colors duration-150 ease-out hover:border-text-primary/25 hover:bg-text-primary/[0.05] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
            >
              <span>{s.name}</span>
              <span
                className={`font-mono text-[12px] font-bold uppercase tracking-[1px] ${
                  // Flagged is the one reason that costs points if ignored, so
                  // it alone takes the warning colour the badges and the strip
                  // use for it.
                  s.reason === "Flagged"
                    ? "text-amber-700 dark:text-amber-300"
                    : "text-text-primary/55"
                }`}
              >
                {s.reason}
              </span>
              <ArrowRight
                aria-hidden="true"
                className="size-4 shrink-0 text-text-primary/40 transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
