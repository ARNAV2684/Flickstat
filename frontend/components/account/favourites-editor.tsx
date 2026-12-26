"use client";

import { useState, type ReactNode } from "react";
import {
  FavouritesForm,
  type OnboardingTeam,
} from "@/components/auth/favourites-form";
import type { Competition } from "@/lib/queries/competitions";

/**
 * The onboarding picker, folded away behind a button. `children` is what shows
 * while it is closed.
 */
export function FavouritesEditor({
  competitions,
  teams,
  competitionId,
  teamId,
  action,
  children,
}: {
  competitions: Competition[];
  teams: OnboardingTeam[];
  competitionId: string | null;
  teamId: string | null;
  /** The button's words, e.g. "Change". */
  action: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  if (open) {
    return (
      <FavouritesForm
        competitions={competitions}
        teams={teams}
        initialCompetitionId={competitionId}
        initialTeamId={teamId}
        onSaved={close}
        onCancel={close}
      />
    );
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">{children}</div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-lg border border-text-primary/[0.12] px-3.5 py-1.5 text-label-small text-text-primary/85 transition-colors hover:bg-text-primary/[0.05]"
      >
        {action}
      </button>
    </div>
  );
}
