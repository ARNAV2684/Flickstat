import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  getAvailableRounds,
  getLeaderboard,
  getScoredMatches,
  type LeaderboardRow,
} from "@/lib/queries/predictions";
import { getUser } from "@/lib/auth/dal";
import { LeaderboardMatchSelect } from "@/components/worldcup/leaderboard-match-select";

export const metadata: Metadata = {
  title: "Prediction Leaderboard · World Cup 2026 | FlickStat",
  description: "Who's reading the World Cup best — ranked by tactical prediction accuracy.",
};

type Scope = "overall" | "round" | "game";
type SP = Promise<{ scope?: string; round?: string; match?: string }>;

export default function LeaderboardPage({ searchParams }: { searchParams: SP }) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <header className="mb-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
          World Cup 2026 · Predictions
        </p>
        <h1 className="mt-1 text-[24px] font-bold text-text-primary">Leaderboard</h1>
        <p className="mt-1 text-[13px] text-text-primary/50">
          Total points across scored matches — overall, by round, or by a single match.
        </p>
      </header>

      <Suspense
        fallback={<div className="h-72 animate-pulse rounded-[var(--radius-card)] bg-text-primary/[0.02]" />}
      >
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// searchParams is uncached/dynamic — read it INSIDE the Suspense boundary
// (Cache Components forbids accessing it in the page body outside Suspense).
async function Content({ searchParams }: { searchParams: SP }) {
  const user = await getUser();
  if (!user) redirect("/login?next=/worldcup/leaderboard");

  const sp = await searchParams;
  const scope: Scope =
    sp.scope === "round" || sp.scope === "game" ? sp.scope : "overall";
  return (
    <>
      <Tabs active={scope} />
      <Board scope={scope} round={sp.round} match={sp.match} />
    </>
  );
}

function Tabs({ active }: { active: Scope }) {
  const tabs: { key: Scope; label: string; href: string }[] = [
    { key: "overall", label: "Overall", href: "/worldcup/leaderboard" },
    { key: "round", label: "By round", href: "/worldcup/leaderboard?scope=round" },
    { key: "game", label: "By match", href: "/worldcup/leaderboard?scope=game" },
  ];
  return (
    <div className="flex gap-1 rounded-full border border-text-primary/[0.06] bg-text-primary/[0.02] p-1">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={`flex-1 rounded-full px-3 py-1.5 text-center text-[13px] font-medium transition ${
            active === t.key
              ? "bg-text-primary/[0.08] text-text-primary"
              : "text-text-primary/55 hover:text-text-primary/80"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

async function Board({
  scope,
  round,
  match,
}: {
  scope: Scope;
  round?: string;
  match?: string;
}) {
  let rows: LeaderboardRow[] = [];
  let selector: React.ReactNode = null;
  let emptyMsg = "No scored matches yet — the leaderboard fills in once results are released.";

  if (scope === "overall") {
    rows = await getLeaderboard();
  } else if (scope === "round") {
    const rounds = await getAvailableRounds();
    if (rounds.length === 0) {
      return <Empty msg="No rounds have been scored yet." />;
    }
    // default to the latest scored round
    const active =
      round && rounds.some((r) => r.round_key === round)
        ? round
        : rounds[rounds.length - 1].round_key;
    rows = await getLeaderboard({ roundKey: active });
    selector = (
      <Pills
        items={rounds.map((r) => ({ key: r.round_key, label: r.round_label }))}
        activeKey={active}
        href={(k) => `/worldcup/leaderboard?scope=round&round=${encodeURIComponent(k)}`}
      />
    );
    emptyMsg = "No entries scored for this round yet.";
  } else {
    const games = await getScoredMatches();
    if (games.length === 0) {
      return <Empty msg="No matches have been scored yet." />;
    }
    // list is round-ascending → newest scored match is last; default to it.
    const active =
      match && games.some((g) => String(g.match_no) === match)
        ? Number(match)
        : games[games.length - 1].match_no;
    rows = await getLeaderboard({ matchNo: active });
    selector = <LeaderboardMatchSelect games={games} active={active} />;
    emptyMsg = "No entries scored for this match yet.";
  }

  return (
    <div className="mt-4">
      {selector}
      {rows.length === 0 ? (
        <Empty msg={emptyMsg} />
      ) : (
        <Table rows={rows} showPlayed={scope !== "game"} />
      )}
    </div>
  );
}

function Pills({
  items,
  activeKey,
  href,
}: {
  items: { key: string; label: string }[];
  activeKey: string;
  href: (key: string) => string;
}) {
  return (
    <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((it) => (
        <Link
          key={it.key}
          href={href(it.key)}
          className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12.5px] transition ${
            it.key === activeKey
              ? "border-amber-300/40 bg-amber-300/10 text-amber-200"
              : "border-text-primary/[0.08] bg-text-primary/[0.02] text-text-primary/60 hover:text-text-primary/85"
          }`}
        >
          {it.label}
        </Link>
      ))}
    </div>
  );
}

function Table({ rows, showPlayed }: { rows: LeaderboardRow[]; showPlayed: boolean }) {
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018]">
      <div className="flex items-center gap-3 border-b border-text-primary/[0.06] px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-text-primary/35">
        <span className="w-8">#</span>
        <span className="flex-1">Player</span>
        <span className="w-16 text-right">Acc %</span>
        {showPlayed && <span className="w-14 text-right">Played</span>}
        <span className="w-20 text-right">Points</span>
      </div>
      {rows.map((r) => (
        <div
          key={r.user_id}
          className="flex items-center gap-3 border-b border-text-primary/[0.03] px-4 py-3 last:border-0"
        >
          <span className="w-8 font-mono text-[14px] font-bold text-text-primary/70">{r.rank}</span>
          <span className="flex-1 truncate text-[14px] text-text-primary/90">{r.name}</span>
          <span className="w-16 text-right font-mono text-[13px] text-text-primary/60">
            {r.tactical_accuracy == null ? "—" : `${r.tactical_accuracy.toFixed(0)}%`}
          </span>
          {showPlayed && (
            <span className="w-14 text-right font-mono text-[13px] text-text-primary/60">
              {r.matches_played}
            </span>
          )}
          <span className="w-20 text-right font-mono text-[14px] font-bold text-text-primary">
            {r.total_points.toFixed(0)}
          </span>
        </div>
      ))}
    </div>
  );
}

function Empty({ msg }: { msg: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-6 text-center text-[14px] text-text-primary/55">
      {msg}
    </div>
  );
}
