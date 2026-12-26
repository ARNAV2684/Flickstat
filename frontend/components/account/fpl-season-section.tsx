import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { getFplSeason, type FplSeason } from "@/lib/queries/fpl-season";
import { FplSeasonChart } from "./fpl-season-chart";

/**
 * The linked FPL team's season so far.
 *
 * Only the signed-in user sees this. The manager name is personal data and is
 * not on `profiles`, which anyone can read (migration 0174).
 */
export async function FplSeasonSection({ managerId }: { managerId: number }) {
  const season = await getFplSeason(managerId);

  switch (season.state) {
    case "ok":
      return <FplSeasonCard season={season} />;
    case "not_started":
      return (
        <FplNotice action={{ href: "/fantasy/team", label: "Your FPL team" }}>
          Your season appears here after your first gameweek.
        </FplNotice>
      );
    case "unknown_manager":
      return (
        <FplNotice action={{ href: "/fantasy/connect", label: "Check team ID" }}>
          FPL has no team with the ID you saved.
        </FplNotice>
      );
    case "unavailable":
      return (
        <FplNotice>
          FPL isn&apos;t responding, so we can&apos;t show your season. Try again
          in a few minutes.
        </FplNotice>
      );
  }
}

/** Shown in place of the season to anyone without a linked team. */
export function FplConnectPrompt() {
  return (
    <FplNotice action={{ href: "/fantasy/connect", label: "Connect FPL team" }}>
      Connect your Fantasy Premier League team to see your points, rank and
      mini-leagues here.
    </FplNotice>
  );
}

export function FplSeasonCard({ season }: { season: FplSeason }) {
  return (
    <section aria-labelledby="fpl-season">
      <SectionHeading>
        <Link
          href="/fantasy/team"
          className="flex items-center gap-0.5 text-label-small text-text-primary/75 transition-colors hover:text-text-primary"
        >
          Full team
          <ChevronRight aria-hidden className="size-3.5" />
        </Link>
      </SectionHeading>

      <div className="@container rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018]">
        <div className="px-4 pt-4 @lg:px-5">
          <p className="truncate text-title-xs text-text-primary">
            {season.teamName ?? "Your team"}
          </p>
          {season.managerName ? (
            <p className="truncate text-body-small text-text-primary/65">
              {season.managerName}
            </p>
          ) : null}
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 px-4 @lg:grid-cols-3 @lg:px-5">
          <Figure label="Total points">
            {season.totalPoints.toLocaleString("en-GB")}
          </Figure>
          <Figure label="Team value">
            {season.teamValue === null ? "—" : `£${season.teamValue.toFixed(1)}m`}
          </Figure>
          <Figure
            label="Overall rank"
            className="col-span-2 @lg:col-span-1 @lg:col-start-2 @lg:row-start-1"
            note={<RankGain gain={season.rankGain} />}
          >
            {season.overallRank?.toLocaleString("en-GB") ?? "—"}
          </Figure>
        </dl>

        <div className="mt-5 border-t border-text-primary/[0.06] p-4 @lg:p-5">
          <FplSeasonChart gameweeks={season.gameweeks} />
        </div>

        {season.asOf !== null ? (
          <p className="border-t border-text-primary/[0.06] px-4 py-3 text-body-small text-text-primary/70 @lg:px-5">
            FPL isn&apos;t responding. These are your figures after gameweek{" "}
            {season.asOf}.
          </p>
        ) : null}
      </div>
    </section>
  );
}

function SectionHeading({ children }: { children?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 id="fpl-season" className="text-title-small text-text-primary">
        FPL season
      </h2>
      {children}
    </div>
  );
}

function FplNotice({
  action,
  children,
}: {
  action?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="fpl-season">
      <SectionHeading />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-4 sm:p-5">
        <p className="max-w-[52ch] text-body-medium text-text-primary/75">
          {children}
        </p>
        {action ? (
          <Link
            href={action.href}
            className="shrink-0 rounded-lg bg-text-primary px-4 py-2 text-label-medium text-bg-primary transition-opacity hover:opacity-85"
          >
            {action.label}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function Figure({
  label,
  note,
  className = "",
  children,
}: {
  label: string;
  note?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <dt className="text-body-small text-text-primary/65">{label}</dt>
      <dd className="mt-0.5 text-stat-medium text-text-primary">{children}</dd>
      {note ? <dd>{note}</dd> : null}
    </div>
  );
}

function RankGain({ gain }: { gain: number | null }) {
  if (!gain) return null;
  const up = gain > 0;
  const Arrow = up ? ArrowUp : ArrowDown;
  return (
    <span className="mt-0.5 flex gap-1 text-body-small text-text-primary/75">
      <Arrow
        aria-hidden
        className={`mt-0.5 size-3.5 shrink-0 ${up ? "text-emerald-700 dark:text-result-win" : "text-red-700 dark:text-result-loss"}`}
      />
      {up ? "Up" : "Down"} {Math.abs(gain).toLocaleString("en-GB")} this gameweek
    </span>
  );
}
