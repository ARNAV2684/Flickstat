import type { PlayerWithStats } from "@/types/player";
import type { Match } from "@/types/match";
import type { Team } from "@/types/team";
import type {
  FeedCard,
  Shot,
  StatSparkCard,
  ShotMapCard,
  HeadToHeadCard,
  DidYouKnowCard,
  MatchResultCard,
} from "@/types/feed";

interface BuildFeedInput {
  players: PlayerWithStats[];
  creators: PlayerWithStats[];
  shots: Shot[];
  matches: Match[];
  teams: Team[];
}

function findTeam(teamName: string | null | undefined, teams: Team[]): Team | undefined {
  if (!teamName) return undefined;
  const lower = teamName.toLowerCase();
  return teams.find(
    (t) =>
      t.name.toLowerCase() === lower ||
      (t.normalized_name && lower.includes(t.normalized_name.toLowerCase()))
  );
}

function findTeamBadge(teamName: string | null | undefined, teams: Team[]): string | null {
  return findTeam(teamName, teams)?.badge_url ?? null;
}

function findTeamSlug(teamName: string | null | undefined, teams: Team[]): string | null {
  const t = findTeam(teamName, teams);
  return t ? t.normalized_name.replace(/ /g, "-") : null;
}

function generateFacts(
  players: PlayerWithStats[],
  creators: PlayerWithStats[]
): DidYouKnowCard[] {
  const facts: DidYouKnowCard[] = [];
  const withGoals = players.filter((p) => p.goals_us && p.npxg_us != null);

  // xG overperformer (from top scorers)
  const overperformers = withGoals
    .map((p) => ({ player: p, diff: (p.goals_us ?? 0) - Number(p.npxg_us ?? 0) }))
    .sort((a, b) => b.diff - a.diff);

  if (overperformers[0]?.diff > 1) {
    const { player: p, diff } = overperformers[0];
    facts.push({
      type: "did-you-know",
      fact: `${p.name} has ${p.goals_us} goals from ${Number(p.npxg_us).toFixed(1)} npxG — a +${diff.toFixed(1)} overperformance.`,
      player: p,
    });
  }

  // Most creative (from separate creators query — searches ALL players)
  const topCreator = creators[0];
  if (topCreator) {
    facts.push({
      type: "did-you-know",
      fact: `${topCreator.name} leads the league with ${Number(topCreator.xa_us).toFixed(1)} xA this season.`,
      player: topCreator,
    });
  }

  // Most efficient (from top scorers)
  const efficient = withGoals
    .filter((p) => (p.goals_us ?? 0) >= 5 && (p.minutes_us ?? 0) > 0)
    .map((p) => ({ player: p, mpg: (p.minutes_us ?? 0) / (p.goals_us ?? 1) }))
    .sort((a, b) => a.mpg - b.mpg);

  if (efficient[0]) {
    facts.push({
      type: "did-you-know",
      fact: `${efficient[0].player.name} scores every ${Math.round(efficient[0].mpg)} minutes — the most efficient striker in the EPL.`,
      player: efficient[0].player,
    });
  }

  return facts;
}

export function buildFeed(input: BuildFeedInput): FeedCard[] {
  const { players, creators, shots, matches, teams } = input;
  const pool: FeedCard[] = [];

  if (players.length === 0) return pool;

  // --- Stat Sparks ---
  pool.push({
    type: "stat-spark",
    player: players[0],
    stat: "goals",
    value: players[0].goals_us ?? 0,
    label: "Goals this season",
    rank: 1,
  } satisfies StatSparkCard);

  const topAssister = [...players].sort(
    (a, b) => (b.assists_us ?? 0) - (a.assists_us ?? 0)
  )[0];
  if (topAssister) {
    pool.push({
      type: "stat-spark",
      player: topAssister,
      stat: "assists",
      value: topAssister.assists_us ?? 0,
      label: "Assists this season",
      rank: 1,
    });
  }

  const topRated = [...players]
    .filter((p) => p.overall_rating_ws != null)
    .sort((a, b) => Number(b.overall_rating_ws) - Number(a.overall_rating_ws))[0];
  if (topRated) {
    pool.push({
      type: "stat-spark",
      player: topRated,
      stat: "rating",
      value: Number(Number(topRated.overall_rating_ws).toFixed(2)),
      label: "Highest rated player",
      rank: 1,
    });
  }

  // --- Shot Maps (top 3 scorers) ---
  for (let i = 0; i < Math.min(3, players.length); i++) {
    const p = players[i];
    if (!p.player_id_us) continue;
    const pShots = shots.filter((s) => s.player_id_us === p.player_id_us);
    if (pShots.length > 0) {
      pool.push({ type: "shot-map", player: p, shots: pShots } satisfies ShotMapCard);
    }
  }

  // --- Head to Head ---
  if (players.length >= 2) {
    pool.push({
      type: "h2h",
      stat: "Goals",
      playerA: players[0],
      playerB: players[1],
      valueA: players[0].goals_us ?? 0,
      valueB: players[1].goals_us ?? 0,
    } satisfies HeadToHeadCard);
  }

  // --- Did You Know ---
  pool.push(...generateFacts(players, creators));

  // --- Match Results ---
  for (const m of matches.slice(0, 6)) {
    pool.push({
      type: "match-result",
      match: m,
      homeBadge: findTeamBadge(m.home_team, teams),
      awayBadge: findTeamBadge(m.away_team, teams),
      homeSlug: findTeamSlug(m.home_team, teams),
      awaySlug: findTeamSlug(m.away_team, teams),
    } satisfies MatchResultCard);
  }

  // --- Interleave: never two same card types in a row ---
  return interleave(pool);
}

function interleave(pool: FeedCard[]): FeedCard[] {
  const byType = new Map<string, FeedCard[]>();
  for (const card of pool) {
    const arr = byType.get(card.type) ?? [];
    arr.push(card);
    byType.set(card.type, arr);
  }

  const result: FeedCard[] = [];
  let lastType = "";
  const priority = ["stat-spark", "shot-map", "match-result", "did-you-know", "h2h"];
  let safety = 100;

  while (safety-- > 0) {
    const available = priority.filter(
      (t) => t !== lastType && (byType.get(t)?.length ?? 0) > 0
    );
    if (available.length === 0) {
      // Dump remaining (same type in a row is ok at the tail)
      for (const [, arr] of byType) result.push(...arr);
      break;
    }
    const pick = available[0];
    const arr = byType.get(pick)!;
    result.push(arr.shift()!);
    if (arr.length === 0) byType.delete(pick);
    lastType = pick;
  }

  return result;
}
