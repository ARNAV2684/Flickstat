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
 * read from the BSD lineup feed (`wc_raw_bsd_lineups`, populated by the live
 * pipeline ~1h before kickoff). Resolves match_no → `wc_matches.bsd_event_id`,
 * then returns the 11 starters per side (split by `is_home`), ordered by
 * `lineup_index`. Player `id` is the BSD player id (stable key); the pass-links
 * payload stores names. Returns empty (graceful "XI not announced") when the
 * match isn't mapped to BSD yet or the lineup hasn't dropped — not cached, so
 * a confirmed XI replacing a predicted one shows on the next load.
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

  const { data: rows } = await supabase
    .from("wc_raw_bsd_lineups")
    .select("bsd_player_id, name, is_home, lineup_index")
    .eq("bsd_event_id", eventId)
    .eq("is_starter", true)
    .order("lineup_index", { ascending: true });

  const home: LineupPlayer[] = [];
  const away: LineupPlayer[] = [];
  for (const r of rows ?? []) {
    if (!r.name) continue;
    const player: LineupPlayer = { id: String(r.bsd_player_id), name: r.name };
    (r.is_home ? home : away).push(player);
  }
  return { home, away };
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

/** Global leaderboard from the pg_leaderboard view, joined to profile names. */
export async function getLeaderboard(limit = 100): Promise<LeaderboardRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pg_leaderboard")
    .select("user_id, matches_played, total_points, tactical_accuracy")
    .order("total_points", { ascending: false })
    .limit(limit);
  if (!data || data.length === 0) return [];

  const ids = data.map((r) => r.user_id as string);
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

  return data.map((r, i) => {
    const p = byId.get(r.user_id as string);
    // The chosen username is the player's identity — lead with it (as @handle).
    // Fall back to the display name, then Anonymous, for anyone who skipped
    // /welcome and never set a handle.
    const name = p?.username
      ? `@${p.username}`
      : p?.display_name ?? "Anonymous";
    return {
      rank: i + 1,
      user_id: r.user_id as string,
      name,
      matches_played: r.matches_played as number,
      total_points: Number(r.total_points ?? 0),
      tactical_accuracy:
        r.tactical_accuracy == null ? null : Number(r.tactical_accuracy),
    };
  });
}
