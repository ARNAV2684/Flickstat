import { createClient } from "@/lib/supabase/server";
import { getMatchColours } from "@/lib/utils/match-colors";
import { WC_THEME } from "@/lib/constants/wc";
import type {
  MatchWindow,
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
