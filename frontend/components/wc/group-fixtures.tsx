import Image from "next/image";
import Link from "next/link";
import { wcMatchHref, wcTeamHref } from "@/lib/constants/wc";
import { KickoffTime } from "./kickoff-time";
import type { WcGroupFixture, WcMatchTeam } from "@/types/wc";

/**
 * The six group-stage fixtures. Each row: local kickoff time + stadium, then
 * home — (score | "vs") — away with both teams clickable to their nation
 * page (Vedant's scope; 404s for now). Shows the scoreline once a match is
 * finished, otherwise the kickoff time.
 */

function TeamSide({
  team,
  align,
}: {
  team: WcMatchTeam | null;
  align: "left" | "right";
}) {
  const badge = team?.badge_url ? (
    <Image
      src={team.badge_url}
      alt=""
      width={24}
      height={24}
      className="object-contain shrink-0"
    />
  ) : (
    <span className="w-6 h-6 rounded-full bg-text-primary/10 shrink-0" />
  );

  const name = (
    <span className="text-[14px] font-semibold text-text-primary/90 truncate">
      {team?.country_name ?? "TBD"}
    </span>
  );

  const inner =
    align === "right" ? (
      <>
        {name}
        {badge}
      </>
    ) : (
      <>
        {badge}
        {name}
      </>
    );

  const justify = align === "right" ? "justify-end" : "justify-start";

  if (!team) {
    return (
      <div className={`flex-1 flex items-center gap-2.5 min-w-0 ${justify}`}>
        {inner}
      </div>
    );
  }

  // relative z-10 lifts the team link above the row-wide match overlay link.
  return (
    <Link
      href={wcTeamHref(team.normalized_name)}
      className={`relative z-10 flex-1 flex items-center gap-2.5 min-w-0 ${justify} hover:opacity-80 transition-opacity`}
    >
      {inner}
    </Link>
  );
}

function FixtureRow({ fixture }: { fixture: WcGroupFixture }) {
  const finished = fixture.status === "finished";
  const matchLabel =
    fixture.home && fixture.away
      ? `${fixture.home.country_name} vs ${fixture.away.country_name} — match details`
      : `Match ${fixture.match_no} details`;

  return (
    <div className="relative px-4 py-5 md:py-6 transition-colors hover:bg-text-primary/[0.02]">
      {/* Row-wide overlay link to the standalone match page. Team links
          below carry relative z-10 so they stay clickable above it. */}
      <Link
        href={wcMatchHref(fixture.match_no)}
        aria-label={matchLabel}
        className="absolute inset-0"
      />

      {/* Meta line: kickoff (or status) + stadium */}
      <div className="flex items-center justify-between mb-4">
        {finished ? (
          <span className="font-mono text-[12px] uppercase tracking-wide text-text-primary/40">
            Full time
          </span>
        ) : (
          <KickoffTime
            iso={fixture.kickoff_utc}
            className="font-mono text-[12px] text-text-primary/40"
          />
        )}
        {fixture.stadium && (
          <span className="text-[12px] text-text-primary/30 truncate pl-3">
            {fixture.stadium}
          </span>
        )}
      </div>

      {/* Teams + score/vs */}
      <div className="flex items-center gap-3">
        <TeamSide team={fixture.home} align="right" />

        <div className="shrink-0 w-[58px] text-center">
          {finished ? (
            <span className="font-mono text-[16px] font-black text-text-primary tracking-wider">
              {fixture.home_score}-{fixture.away_score}
            </span>
          ) : (
            <span className="font-mono text-[13px] font-bold uppercase tracking-wider text-text-primary/30">
              vs
            </span>
          )}
        </div>

        <TeamSide team={fixture.away} align="left" />
      </div>
    </div>
  );
}

export function GroupFixtures({ fixtures }: { fixtures: WcGroupFixture[] }) {
  if (fixtures.length === 0) return null;

  return (
    <section>
      <p className="font-mono text-[12px] uppercase tracking-[2.5px] text-text-primary/25 mb-4">
        Fixtures
      </p>
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden divide-y divide-text-primary/[0.04]">
        {fixtures.map((f) => (
          <FixtureRow key={f.lens_wc_match_id} fixture={f} />
        ))}
      </div>
    </section>
  );
}
