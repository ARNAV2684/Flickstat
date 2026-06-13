import { createClient } from "@/lib/supabase/server";
import { getMatchColours } from "@/lib/utils/match-colors";
import { WC_THEME } from "@/lib/constants/wc";
import type {
  LineupPlayer,
  MatchLineups,
  MatchWindow,
  PredictionDimension,
  PredictionEntry,
  PredictionItem,
} from "@/types/prediction";

/** Read the timing window for a match (anon-readable). */
export async function getMatchWindow(
  matchNo: number,
): Promise<MatchWindow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pg_match_windows")
    .select(
      "match_no, wc_match_id, kickoff_at, lineups_released_at, predictions_open",
    )
    .eq("match_no", matchNo)
    .maybeSingle<MatchWindow>();
  return data;
}

/** Read the signed-in user's entry + items for a match (RLS: own rows). */
export async function getMyEntry(
  matchNo: number,
): Promise<{ entry: PredictionEntry; items: PredictionItem[] } | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: entry } = await supabase
    .from("pg_entries")
    .select(
      "id, user_id, match_no, banker_dimension, status, total_score, submitted_at",
    )
    .eq("user_id", user.id)
    .eq("match_no", matchNo)
    .maybeSingle<PredictionEntry>();
  if (!entry) return null;

  const { data: items } = await supabase
    .from("pg_items")
    .select("id, entry_id, dimension, payload, score, max_score")
    .eq("entry_id", entry.id);

  return { entry, items: (items ?? []) as PredictionItem[] };
}

/**
 * Starting XIs for a match's lineup-gated dimensions (formation, pass links),
 * via get_wc_predict_lineup (migration 0024). BSD stores each player under TWO
 * id-spaces in wc_raw_bsd_lineups (PR #96); the RPC selects the squad/stats
 * id-space (the authoritative 11/side) and resolves each to its CANONICAL full
 * name so the predicted pass-link names match the scoring actuals. Returns the
 * 11 per side with coarse line (G/D/M/F) + jersey + formation for the pitch.
 * Empty (graceful "XI not announced") when unmapped / lineup not dropped yet;
 * not cached, so a confirmed XI shows on the next load.
 */
export async function getMatchLineups(matchNo: number): Promise<MatchLineups> {
  const supabase = await createClient();

  const { data: match } = await supabase
    .from("wc_matches")
    .select("bsd_event_id")
    .eq("match_no", matchNo)
    .maybeSingle<{ bsd_event_id: number | null }>();
  const eventId = match?.bsd_event_id;
  if (!eventId) return { home: [], away: [] };

  const { data: rows } = await supabase.rpc("get_wc_predict_lineup", {
    p_event_id: eventId,
  });

  const home: LineupPlayer[] = [];
  const away: LineupPlayer[] = [];
  let homeFormation: string | null = null;
  let awayFormation: string | null = null;
  for (const r of (rows ?? []) as {
    is_home: boolean;
    jersey: number | null;
    pos: string | null;
    formation: string | null;
    player_id: string;
    name: string;
  }[]) {
    if (!r.name) continue;
    const player: LineupPlayer = {
      id: r.player_id,
      name: r.name,
      pos: r.pos ?? undefined,
      jersey: r.jersey,
    };
    if (r.is_home) {
      home.push(player);
      homeFormation = r.formation;
    } else {
      away.push(player);
      awayFormation = r.formation;
    }
  }
  return { home, away, homeFormation, awayFormation };
}

/** Released actuals for a match, keyed by dimension (empty until released). */
export async function getMatchActuals(
  matchNo: number,
): Promise<Partial<Record<PredictionDimension, unknown>>> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pg_actuals")
    .select("dimension, actual")
    .eq("match_no", matchNo);
  const out: Partial<Record<PredictionDimension, unknown>> = {};
  for (const r of data ?? []) {
    out[r.dimension as PredictionDimension] = r.actual;
  }
  return out;
}

/**
 * Resolve the two display colours for a WC match from NATION colours
 * (`wc_teams.colour_primary` + `colour_secondary`) — not club colours.
 * Runs the same clash + visibility resolution as the EPL viz, with a neutral
 * WC fallback. Returns lifted, distinguishable hex for home/away.
 */
export async function getNationMatchColours(
  homeTeamId: string,
  awayTeamId: string,
): Promise<{ homeColor: string; awayColor: string }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("wc_teams")
    .select("lens_wc_team_id, colour_primary, colour_secondary")
    .in("lens_wc_team_id", [homeTeamId, awayTeamId]);

  const byId = new Map(
    (data ?? []).map((t) => [
      t.lens_wc_team_id as string,
      t as { colour_primary: string | null; colour_secondary: string | null },
    ]),
  );
  const h = byId.get(homeTeamId);
  const a = byId.get(awayTeamId);

  const { homeColor, awayColor } = getMatchColours(
    { primary: h?.colour_primary ?? null, secondary: h?.colour_secondary ?? null },
    { primary: a?.colour_primary ?? null, secondary: a?.colour_secondary ?? null },
    WC_THEME.neutralAccent,
  );
  return { homeColor, awayColor };
}

export interface ProfileStats {
  total_points: number;
  matches_played: number;
  accuracy: number | null;
  rank: number | null;
  specialist_dimension: PredictionDimension | null;
  specialist_accuracy: number | null;
  called_it: number;
}

/** Tactical-CV stats for a user (rank, accuracy, specialist title, called-it). */
export async function getProfileStats(userId: string): Promise<ProfileStats> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("pg_profile_stats", { uid: userId });
  return (
    (data as ProfileStats | null) ?? {
      total_points: 0,
      matches_played: 0,
      accuracy: null,
      rank: null,
      specialist_dimension: null,
      specialist_accuracy: null,
      called_it: 0,
    }
  );
}

export interface LeaderboardRow {
  rank: number;
  user_id: string;
  name: string;
  matches_played: number;
  total_points: number;
  tactical_accuracy: number | null;
}

export interface RoundOption {
  round_key: string;
  round_label: string;
  round_order: number;
}
export interface MatchOption {
  match_no: number;
  label: string;
  round_label: string;
}

/**
 * Leaderboard, joined to profile names. Scope:
 *   - {} (default)             → Overall (every scored match)
 *   - { roundKey }             → one round (a matchday or a knockout stage)
 *   - { matchNo }              → a single match
 * Backed by the pg_leaderboard_scoped RPC (same honest entry-total + item-
 * accuracy math as the global view, just filtered to the scope's matches).
 */
export async function getLeaderboard(
  opts: { roundKey?: string | null; matchNo?: number | null; limit?: number } = {},
): Promise<LeaderboardRow[]> {
  const { roundKey = null, matchNo = null, limit = 100 } = opts;
  const supabase = await createClient();

  const { data } = await supabase.rpc("pg_leaderboard_scoped", {
    p_round_key: roundKey,
    p_match_no: matchNo,
  });
  if (!data || data.length === 0) return [];

  // The RPC doesn't order/limit — rank here (small result set).
  const ranked = [...data]
    .sort((a, b) => Number(b.total_points ?? 0) - Number(a.total_points ?? 0))
    .slice(0, limit);

  const ids = ranked.map((r) => r.user_id as string);
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, username, display_name")
    .in("id", ids);
  const byId = new Map(
    (profiles ?? []).map((p) => [
      p.id as string,
      p as { username: string | null; display_name: string | null },
    ]),
  );

  return ranked.map((r, i) => {
    const p = byId.get(r.user_id as string);
    const name = p?.username
      ? `@${p.username}`
      : p?.display_name ?? "Anonymous";
    return {
      rank: i + 1,
      user_id: r.user_id as string,
      name,
      matches_played: Number(r.matches_played ?? 0),
      total_points: Number(r.total_points ?? 0),
      tactical_accuracy:
        r.tactical_accuracy == null ? null : Number(r.tactical_accuracy),
    };
  });
}

/** Rounds that have at least one scored entry (for the Round tab selector). */
export async function getAvailableRounds(): Promise<RoundOption[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("pg_available_rounds");
  return (data ?? []) as RoundOption[];
}

/** Matches that have a scored entry (for the Game tab selector), newest first. */
export async function getScoredMatches(): Promise<MatchOption[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("pg_scored_matches");
  return ((data ?? []) as { match_no: number; label: string; round_label: string }[]).map(
    (m) => ({ match_no: m.match_no, label: m.label, round_label: m.round_label }),
  );
}

export interface MyPrediction {
  match_no: number;
  label: string;
  status: string; // 'draft' | 'scored'
  total_score: number | null;
  kicked_off: boolean; // kickoff has passed (so a draft is locked, awaiting results)
}

/**
 * The signed-in user's own predictions (any status), newest match first — for
 * the account page's history list. Each links to the match's predict page,
 * which already renders the prediction-vs-actual overlay once scored. RLS lets
 * a user read their own entries.
 */
export async function getMyPredictions(userId: string): Promise<MyPrediction[]> {
  const supabase = await createClient();
  const { data: entries } = await supabase
    .from("pg_entries")
    .select("match_no, status, total_score")
    .eq("user_id", userId)
    .order("match_no", { ascending: false });
  if (!entries || entries.length === 0) return [];

  const matchNos = entries.map((e) => e.match_no);
  const { data: matches } = await supabase
    .from("wc_matches")
    .select("match_no, home_team_id, away_team_id, home_slot_label, away_slot_label, kickoff_utc")
    .in("match_no", matchNos);
  const teamIds = [
    ...new Set(
      (matches ?? [])
        .flatMap((m) => [m.home_team_id, m.away_team_id])
        .filter(Boolean) as string[],
    ),
  ];
  const { data: teams } = teamIds.length
    ? await supabase.from("wc_teams").select("lens_wc_team_id, country_name").in("lens_wc_team_id", teamIds)
    : { data: [] };
  const teamName = new Map((teams ?? []).map((t) => [t.lens_wc_team_id, t.country_name]));
  const byMatch = new Map((matches ?? []).map((m) => [m.match_no, m]));

  const now = Date.now();
  return entries.map((e) => {
    const m = byMatch.get(e.match_no);
    const home = m ? teamName.get(m.home_team_id) ?? m.home_slot_label ?? "TBD" : "TBD";
    const away = m ? teamName.get(m.away_team_id) ?? m.away_slot_label ?? "TBD" : "TBD";
    return {
      match_no: e.match_no,
      label: `${home} v ${away}`,
      status: e.status as string,
      total_score: e.total_score as number | null,
      kicked_off: m?.kickoff_utc ? new Date(m.kickoff_utc).getTime() <= now : false,
    };
  });
}
