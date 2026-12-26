import type { ReactNode } from "react";
import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import type { OnboardingTeam } from "@/components/auth/favourites-form";
import type { Competition } from "@/lib/queries/competitions";
import { FavouritesEditor } from "./favourites-editor";
import { UsernameEditor } from "./username-editor";

/** What can be changed, one row each. */
export function AccountSettings({
  competitions,
  teams,
  competitionId,
  teamId,
  leagueName,
  clubName,
  username,
  hasFplTeam,
}: {
  competitions: Competition[];
  teams: OnboardingTeam[];
  competitionId: string | null;
  teamId: string | null;
  leagueName: string | null;
  clubName: string | null;
  username: string | null;
  hasFplTeam: boolean;
}) {
  return (
    <section aria-labelledby="settings">
      <h2 id="settings" className="mb-3 text-title-small text-text-primary">
        Settings
      </h2>
      <div className="divide-y divide-text-primary/[0.06] rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018]">
        {/* Nothing to pick from means the lists failed to load, not that
            there are no leagues. */}
        {competitions.length > 0 ? (
          <Row>
            <FavouritesEditor
              competitions={competitions}
              teams={teams}
              competitionId={competitionId}
              teamId={teamId}
              action={competitionId ? "Change" : "Choose"}
            >
              <SettingText
                label="League and club"
                value={
                  [leagueName, clubName].filter(Boolean).join(", ") || "Not set"
                }
              />
            </FavouritesEditor>
          </Row>
        ) : null}
        <Row>
          <UsernameEditor current={username} />
        </Row>
        <Row>
          <div className="flex items-center justify-between gap-3">
            <SettingText
              label="FPL team"
              value={hasFplTeam ? "Connected" : "Not connected"}
            />
            <Link
              href="/fantasy/connect"
              className="shrink-0 rounded-lg border border-text-primary/[0.12] px-3.5 py-1.5 text-label-small text-text-primary/85 transition-colors hover:bg-text-primary/[0.05]"
            >
              {hasFplTeam ? "Change" : "Connect"}
            </Link>
          </div>
        </Row>
        <form action={signOut}>
          <button
            type="submit"
            className="w-full rounded-b-[var(--radius-card)] px-4 py-3.5 text-left text-label-medium text-red-700 transition-colors hover:bg-red-500/[0.06] dark:text-red-400"
          >
            Sign out
          </button>
        </form>
      </div>
    </section>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="px-4 py-3.5">{children}</div>;
}

function SettingText({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-body-small text-text-primary/65">{label}</p>
      <p className="truncate text-label-medium text-text-primary">{value}</p>
    </div>
  );
}
