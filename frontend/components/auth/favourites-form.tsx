"use client";

import { useActionState, useMemo, useState } from "react";
import { saveFavourites, type AuthFormState } from "@/app/(auth)/actions";
import { LEAGUE_CRESTS, isLeagueId } from "@/lib/constants/leagues";
import type { Competition } from "@/lib/queries/competitions";

export type OnboardingTeam = {
  lens_team_id: string;
  name: string;
  badge_url: string | null;
  competition_id: string;
};

/**
 * Onboarding: which league, and which club.
 *
 * The league decides what the home page opens on, so it is required. The club
 * is optional; /account follows it when there is one.
 *
 * Two callers. Onboarding passes `next` and is redirected there. /account
 * passes `onSaved` and stays where it is.
 *
 * Clubs are filtered to the chosen league rather than listed all at once.
 * Forty clubs in one grid is a wall; twenty after a choice is a shortlist. It
 * also makes the dependency obvious: pick a league, then your side in it.
 *
 * Everything is rendered from data — competitions and teams are passed in from
 * the server — so a new league appears here the moment it has data, with no
 * change to this file.
 */
export function FavouritesForm({
  competitions,
  teams,
  next = "/",
  initialCompetitionId,
  initialTeamId,
  onSaved,
  onCancel,
}: {
  competitions: Competition[];
  teams: OnboardingTeam[];
  next?: string;
  initialCompetitionId?: string | null;
  initialTeamId?: string | null;
  /** Stay on this page and call this, instead of redirecting to `next`. */
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(
    async (previous, formData) => {
      const result = await saveFavourites(previous, formData);
      if (result?.success) onSaved?.();
      return result;
    },
    {},
  );

  // A saved league can stop being offered; the first one is then the default.
  const [competitionId, setCompetitionId] = useState<string>(
    (competitions.find((c) => c.competition_id === initialCompetitionId) ??
      competitions[0])?.competition_id ?? "",
  );
  const [teamId, setTeamId] = useState<string>(initialTeamId ?? "");

  const leagueTeams = useMemo(
    () =>
      teams
        .filter((t) => t.competition_id === competitionId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [teams, competitionId],
  );

  return (
    <form action={formAction} className="space-y-7">
      <input type="hidden" name="next" value={next} />
      {onSaved ? <input type="hidden" name="stay" value="1" /> : null}
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="team_id" value={teamId} />

      {/* ── League ── */}
      <fieldset>
        <legend className="mb-3 text-label-medium text-text-primary/80">
          Which league do you follow?
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {competitions.map((c) => {
            const active = c.competition_id === competitionId;
            const crest = isLeagueId(c.slug) ? LEAGUE_CRESTS[c.slug] : null;
            const accent = c.colour_primary ?? undefined;
            return (
              <button
                key={c.competition_id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCompetitionId(c.competition_id);
                  // The old pick belongs to the old league.
                  setTeamId("");
                }}
                className={[
                  "flex flex-col items-center gap-2 rounded-xl border px-3 py-4 transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30",
                  active
                    ? "border-text-primary/15 bg-text-primary/[0.06]"
                    : "border-text-primary/[0.06] hover:bg-text-primary/[0.03]",
                ].join(" ")}
                style={
                  active && accent
                    ? { backgroundColor: `${accent}1f`, borderColor: `${accent}66` }
                    : undefined
                }
              >
                {crest ? (
                  <img
                    src={crest.logo}
                    alt=""
                    width={30}
                    height={crest.logoHeight}
                    style={{ width: 30, height: crest.logoHeight }}
                    className={[
                      "object-contain",
                      crest.logoDark ? "dark:hidden" : "",
                      active ? "" : "opacity-60 saturate-50",
                    ].join(" ")}
                  />
                ) : null}
                {crest?.logoDark ? (
                  <img
                    src={crest.logoDark}
                    alt=""
                    width={30}
                    height={crest.logoHeight}
                    style={{ width: 30, height: crest.logoHeight }}
                    className={[
                      "hidden object-contain dark:block",
                      active ? "" : "opacity-60 saturate-50",
                    ].join(" ")}
                  />
                ) : null}
                <span
                  className={
                    active
                      ? "text-label-small text-text-primary"
                      : "text-body-small text-text-primary/50"
                  }
                >
                  {c.name}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* ── Club ── */}
      <fieldset>
        <legend className="mb-1 text-label-medium text-text-primary/80">
          And your club?
        </legend>
        <p className="mb-3 text-body-small text-text-primary/60">
          Optional — you can skip this.
        </p>
        <div className="grid max-h-64 grid-cols-4 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-5">
          {leagueTeams.map((t) => {
            const active = t.lens_team_id === teamId;
            return (
              <button
                key={t.lens_team_id}
                type="button"
                aria-pressed={active}
                aria-label={t.name}
                title={t.name}
                onClick={() => setTeamId(active ? "" : t.lens_team_id)}
                className={[
                  "flex aspect-square items-center justify-center rounded-lg border transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30",
                  active
                    ? "border-orange-300 dark:border-orange-500/60 bg-orange-50 dark:bg-orange-500/10"
                    : "border-text-primary/[0.06] hover:bg-text-primary/[0.03]",
                ].join(" ")}
              >
                {t.badge_url ? (
                  <img
                    src={t.badge_url}
                    alt=""
                    width={26}
                    height={26}
                    className={[
                      "h-[26px] w-[26px] object-contain transition-opacity",
                      active ? "opacity-100" : "opacity-55",
                    ].join(" ")}
                  />
                ) : (
                  <span className="px-1 text-center text-label-small break-all text-text-primary/45">
                    {t.name.slice(0, 10)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </fieldset>

      {state.error ? (
        <p role="alert" className="text-body-small text-red-400">
          {state.error}
        </p>
      ) : null}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending || !competitionId}
          className="flex-1 rounded-lg bg-orange-500 px-4 py-2.5 text-label-medium text-white transition-opacity disabled:opacity-50"
        >
          {pending ? "Saving…" : onSaved ? "Save" : "Continue"}
        </button>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-text-primary/[0.12] px-4 py-2.5 text-label-medium text-text-primary/75 transition-colors hover:bg-text-primary/[0.04]"
          >
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
