import type { Metadata } from "next";
import { Suspense } from "react";
import { FplRetryButton } from "@/components/fantasy/fpl-retry-button";
import { FplStateNotice } from "@/components/fantasy/fpl-state-notice";
import {
  PriceBoard,
  type PriceSquad,
  type PriceView,
} from "@/components/fantasy/prices/price-board";
import { getProfile, getUser } from "@/lib/auth/dal";
import { getFplPriceBoard, getFplWatchlist } from "@/lib/queries/fpl-prices";
import { getFplSquad } from "@/lib/queries/fpl-team";

/**
 * FPL price changes: who is about to rise or fall at the next update.
 *
 * PUBLIC AND INDEXED. Predictions need no account; the watchlist and the
 * squad view do, and ask for one where they are used.
 *
 * ONLY THE NEXT UPDATE, by decision. FPL forecasts three; the page is about
 * the countdown at its top and says nothing past it. The rules are in
 * `lib/utils/fpl-prices.ts`.
 *
 * NO "CONFIRMED CHANGES" TAB YET. It was deferred, not forgotten:
 * `getFplPriceChanges()` already reads the history it would show.
 */

const TITLE = "FPL Price Changes Today: Predicted Rises and Falls";
const DESCRIPTION =
  "Which Fantasy Premier League players are set to rise or fall in price at the next update, with a live countdown, your own squad and a watchlist.";

export const metadata: Metadata = {
  title: `${TITLE} | FlickStat`,
  description: DESCRIPTION,
  alternates: { canonical: "/fantasy/fpl-price-changes" },
  openGraph: { title: TITLE, description: DESCRIPTION },
};

type SearchParams = Promise<{ view?: string }>;

export default function FplPriceChangesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto max-w-lg px-4 py-8 md:max-w-3xl md:px-8 md:py-10 lg:max-w-6xl">
      <h1 className="text-h1 text-text-primary/90">FPL Price Changes Today</h1>
      <p className="mt-2 text-body-medium text-text-primary/60">
        FPL&apos;s own forecast for the next update, with your squad first.{" "}
        <a
          href="#how-it-works"
          className="text-text-primary/80 underline underline-offset-2 transition-colors hover:text-orange-500"
        >
          How price changes work
        </a>
      </p>

      <div className="mt-6">
        {/* The session, the search params and the clock are all read inside
            this boundary; `cacheComponents` rejects them outside one. */}
        <Suspense fallback={<BoardFallback />}>
          <Board searchParams={searchParams} />
        </Suspense>
      </div>

      <HowItWorks />
    </main>
  );
}

async function Board({ searchParams }: { searchParams: SearchParams }) {
  const [{ view }, user, profile, board] = await Promise.all([
    searchParams,
    getUser(),
    getProfile(),
    getFplPriceBoard(),
  ]);

  if (!board) {
    return (
      <FplStateNotice
        variant="alert"
        eyebrow="Couldn't reach FPL"
        title="Price forecasts aren't available right now"
        body="This is usually over in a few minutes, particularly around a deadline or while FPL is updating prices."
      >
        <FplRetryButton />
      </FplStateNotice>
    );
  }

  const managerId = profile?.fpl_manager_id ?? null;
  const [watchlist, squad, now] = await Promise.all([
    user ? getFplWatchlist(user.id) : [],
    readSquad(managerId),
    serverNow(),
  ]);
  const initialView: PriceView =
    view === "squad" || view === "watchlist" ? view : "all";

  return (
    <PriceBoard
      // Remounts when who is looking changes. Next keeps hidden pages alive,
      // so without this someone returning from linking a team would find the
      // board they left, still asking them to link one.
      key={`${user?.id}-${managerId}-${initialView}`}
      board={board}
      now={now}
      signedIn={user !== null}
      initialWatchlist={watchlist}
      squad={squad}
      initialView={initialView}
    />
  );
}

/** Called after the session read: `cacheComponents` allows the clock only once
 *  a render is already known to be per-request. */
async function serverNow(): Promise<number> {
  return Date.now();
}

async function readSquad(managerId: number | null): Promise<PriceSquad> {
  if (!managerId) return { state: "unlinked" };

  const result = await getFplSquad(managerId);
  switch (result.state) {
    case "ok":
      return {
        state: "ok",
        gameweek: result.squad.gameweek.name,
        codes: [...result.squad.xi, ...result.squad.bench].map((p) => p.fpl_code),
      };
    case "not_locked":
      return {
        state: "unavailable",
        message: `Your squad appears here once the ${result.gameweek.name} deadline passes.`,
      };
    case "unknown_manager":
      return {
        state: "unavailable",
        message:
          "FPL doesn't recognise your saved team ID. You can change it on the Fantasy connect page.",
      };
    case "unavailable":
      return {
        state: "unavailable",
        message: "We couldn't read your squad from FPL. Try again in a moment.",
      };
  }
}

function BoardFallback() {
  const box =
    "rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015]";
  return (
    <div className="animate-pulse motion-reduce:animate-none">
      <div className={`h-[220px] md:h-[190px] ${box}`} />
      <div className={`mt-5 h-[52px] ${box}`} />
      <div className={`mt-14 h-[640px] ${box}`} />
    </div>
  );
}

const NOTES: { title: string; body: string }[] = [
  {
    title: "When prices move",
    body: "FPL updates prices once a day, at midnight UTC. A price moves by £0.1m at a time.",
  },
  {
    title: "What the percentage means",
    body: "It is FPL's own measure of how close a player is to his next change, driven by transfers in and out. A plus is heading for a rise, a minus for a fall, and about 100% triggers it.",
  },
  {
    title: "What the forecasts mean",
    body: "“Set to” means FPL projects 100% or more by the next update. “Very likely to” means 95% or more. Transfers keep coming in until then, so neither is a guarantee.",
  },
  {
    title: "Why some players are locked",
    body: "FPL sometimes holds a player's price for a few days. While the lock lasts he can't rise or fall, whatever his percentage says.",
  },
  {
    title: "What it does to your budget",
    body: "When you sell, you keep half of any rise since you bought him, rounded down to £0.1m, so it takes two rises to gain £0.1m. If he drops below what you paid, you lose the full amount.",
  },
];

function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="mt-12 scroll-mt-24 border-t border-text-primary/[0.06] pt-8"
    >
      <h2 className="text-title-medium text-text-primary/90">
        How price changes work
      </h2>
      <dl className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-2">
        {NOTES.map(({ title, body }) => (
          <div key={title}>
            <dt className="text-label-medium text-text-primary/85">{title}</dt>
            <dd className="mt-1 text-body-medium text-text-primary/60">{body}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
