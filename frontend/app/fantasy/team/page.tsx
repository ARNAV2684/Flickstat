import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getProfile } from "@/lib/auth/dal";
import { getFplSquad } from "@/lib/queries/fpl-team";
import { FplChipRail } from "@/components/fantasy/fpl-chip-rail";
import { FplManagerBar } from "@/components/fantasy/fpl-manager-bar";
import { FplPitch } from "@/components/fantasy/fpl-pitch";
import { FplSquadBench, FplSquadXI } from "@/components/fantasy/fpl-squad-layout";

/**
 * PHASE 5. The components are real and wired to live data; the four data
 * states are still placeholder copy — Phase 6 gives them their proper
 * treatment (deadline countdown, relink CTA, retry).
 *
 * THE PITCH IS CAPPED BY HEIGHT, NOT WIDTH. It is a 400:734 portrait now that
 * the bench band is part of it, so width is what makes it tall: a flat 620px
 * cap rendered it over a thousand pixels tall and pushed everything below it
 * off the fold. `(100dvh − 13rem) × 0.545` is the width whose derived height
 * fits what is left after the header, the summary bar and the gaps; the 560px
 * cap stops it growing absurd on a tall monitor. The 0.545 is 400/734 and MUST
 * be updated if the pitch's aspect ratio changes.
 *
 * Widening the page does not mean a bigger pitch — the room goes to the
 * columns beside it. That is the argument for the wider container.
 *
 * noindex: this is one user's private team. `proxy.ts` gates the route on a
 * session, so a crawler would only ever see the sign-in redirect anyway.
 */
export const metadata: Metadata = {
  title: "Your team | FlickStat Fantasy",
  robots: { index: false },
};

const PITCH_WIDTH = "mx-auto w-full max-w-[560px] lg:max-w-[min(560px,max(420px,calc((100dvh-14rem)*0.545)))]";

function Notice({ title, body, cta }: { title: string; body: string; cta?: { href: string; label: string } }) {
  return (
    <div className="mx-auto max-w-md rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-6 py-10 text-center">
      <h1 className="mb-2 text-[18px] font-bold text-text-primary/85">{title}</h1>
      <p className="text-[14px] leading-relaxed text-text-primary/45">{body}</p>
      {cta && (
        <Link
          href={cta.href}
          className="mt-5 inline-block rounded-lg bg-text-primary px-5 py-2.5 text-[14px] font-semibold text-bg-primary transition hover:bg-text-primary/90"
        >
          {cta.label}
        </Link>
      )}
    </div>
  );
}

async function Squad() {
  const profile = await getProfile();
  const managerId = profile?.fpl_manager_id ?? null;

  if (!managerId) {
    return (
      <Notice
        title="No team connected"
        body="Link your FPL team and it shows up here, gameweek by gameweek."
        cta={{ href: "/fantasy/connect", label: "Connect your FPL team" }}
      />
    );
  }

  const result = await getFplSquad(managerId);

  if (result.state === "unknown_manager") {
    return (
      <Notice
        title="We can't find that team"
        body="FPL doesn't recognise the team ID saved on your account. It may have been mistyped."
        cta={{ href: "/fantasy/connect", label: "Update your team ID" }}
      />
    );
  }

  if (result.state === "not_locked") {
    return (
      <Notice
        title={`${result.gameweek.name} hasn't locked yet`}
        body="FPL only publishes a squad once the deadline has passed. Your team appears here as soon as it does."
      />
    );
  }

  if (result.state === "unavailable") {
    return (
      <Notice
        title="Couldn't reach FPL"
        body="The Fantasy Premier League API didn't answer. This is usually brief — try again in a moment."
      />
    );
  }

  const { squad } = result;

  return (
    <>
      <FplManagerBar squad={squad} />

      <div className="mt-4 grid grid-cols-1 items-start gap-4 md:mt-6 lg:grid-cols-[1fr_minmax(0,560px)_1fr] lg:gap-6">
        {/* Flanking columns are Phase 6+ territory — transfers, price moves,
            the fixture ticker. They hold the layout's shape for now. */}
        <div className="hidden lg:block" />

        <div className={PITCH_WIDTH}>
          <FplPitch bench={<FplSquadBench bench={squad.bench} />}>
            <FplSquadXI xi={squad.xi} />
          </FplPitch>
          <p className="mt-2 text-center font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/30">
            {squad.formation}
          </p>
        </div>

        <div className="hidden lg:block" />
      </div>

      <div className="mt-4 md:mt-6">
        <FplChipRail chips={squad.chips} activeChip={squad.activeChip} />
      </div>
    </>
  );
}

/** Reserves the summary bar's height so nothing jumps when the squad lands. */
function SquadFallback() {
  return (
    <div className="animate-pulse">
      <div className="h-[152px] rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015]" />
      <div className={`mt-4 md:mt-6 ${PITCH_WIDTH}`}>
        <div
          className="rounded-[14px] border border-text-primary/[0.04] bg-text-primary/[0.015]"
          style={{ aspectRatio: "400 / 734" }}
        />
      </div>
    </div>
  );
}

export default function FantasyTeamPage() {
  return (
    <div className="py-6 md:py-8">
      <Suspense fallback={<SquadFallback />}>
        <Squad />
      </Suspense>
    </div>
  );
}
