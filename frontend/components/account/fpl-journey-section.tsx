import Link from "next/link";
import { FplJourneyChart } from "@/components/account/fpl-journey-chart";
import { FplMiniLeagues } from "@/components/account/fpl-mini-leagues";
import { getFplJourney, type FplJourneyResult } from "@/lib/queries/fpl-journey";

/** The signed-in user's mini-league ranks and season-by-season FPL record. */
export async function FplJourneySection({ managerId }: { managerId: number }) {
  return <FplJourneyView result={await getFplJourney(managerId)} />;
}

/** Split from the read so every state can be previewed. */
export function FplJourneyView({ result }: { result: FplJourneyResult }) {
  if (result.state !== "ok") {
    return (
      <Section title="Mini-leagues and FPL journey">
        <p className="py-4 text-body-medium text-text-primary/65">
          {result.state === "unknown_manager" ? (
            <>
              FPL has no team with the ID linked to your account.{" "}
              <Link
                href="/fantasy/connect"
                className="text-label-medium text-text-primary underline underline-offset-4"
              >
                Link your team again
              </Link>
            </>
          ) : (
            "FPL isn't responding, so we can't show your leagues or past seasons. Try again in a few minutes."
          )}
        </p>
      </Section>
    );
  }

  const { seasons, joinedLeagues, automaticLeagues } = result.journey;
  const anyMovement = [...joinedLeagues, ...automaticLeagues].some(
    (l) => l.movement !== null,
  );

  return (
    <div className="flex flex-col gap-8">
      <Section
        title="Mini-leagues"
        note={anyMovement ? "Arrows show your move since last gameweek." : undefined}
      >
        <FplMiniLeagues joined={joinedLeagues} automatic={automaticLeagues} />
      </Section>
      <Section title="FPL journey">
        {seasons.length > 0 ? (
          <div className="pt-4">
            <FplJourneyChart seasons={seasons} />
          </div>
        ) : (
          <p className="py-4 text-body-medium text-text-primary/65">
            No seasons yet. Your first one appears after your first gameweek.
          </p>
        )}
      </Section>
    </div>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="@container">
      <h2 className="text-title-small text-text-primary">{title}</h2>
      {note && <p className="text-body-small text-text-primary/65">{note}</p>}
      <div className="mt-3 rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] px-4 @min-[560px]:px-5">
        {children}
      </div>
    </section>
  );
}
