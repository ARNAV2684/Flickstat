import Link from "next/link";
import { getFplNames } from "@/lib/queries/fpl-team";

/**
 * The linked FPL team: whose it is, and what it was called each season.
 *
 * Only the signed-in user sees this. The manager name is personal data and is
 * not on `profiles`, which anyone can read (migration 0174).
 */
export async function FplTeamSection({ managerId }: { managerId: number }) {
  const names = await getFplNames(managerId);
  if (!names) return null;

  return (
    <section>
      <p className="mb-2.5 text-eyebrow text-text-primary/35">Your FPL team</p>
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate text-label-medium text-text-primary/90">
            {names.managerName ?? names.teams[0].teamName}
          </p>
          <Link
            href="/fantasy/connect"
            className="shrink-0 text-label-small text-text-primary/55 transition hover:text-text-primary"
          >
            Change
          </Link>
        </div>
        <ul className="mt-3 flex flex-col gap-2">
          {names.teams.map((t) => (
            <li
              key={t.season ?? "current"}
              className="flex items-baseline justify-between gap-3"
            >
              <span className="min-w-0 truncate text-body-medium text-text-primary/70">
                {t.teamName}
              </span>
              <span className="shrink-0 text-stat-xs text-text-primary/45">
                {t.season ?? "This season"}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
