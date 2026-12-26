import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * Auth Data Access Layer.
 *
 * `getUser`/`getProfile` are memoized per render pass with React `cache`, so
 * calling them in multiple Server Components in one request hits Supabase once.
 * Server code only (imports next/headers via the server client).
 */

export type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  is_anonymous: boolean;
  /** Competition the home page opens on. Null until onboarding is done. */
  favourite_competition_id: string | null;
  /** The user's club, shown on /account. Optional, so null is normal. */
  favourite_team_id: string | null;
  /**
   * Linked Fantasy Premier League entry ("manager") id. Null until the user
   * connects a team on /fantasy/connect. Read as a number even though the
   * column is bigint — FPL ids are ~8 digits, far inside Number.MAX_SAFE_INTEGER.
   */
  fpl_manager_id: number | null;
};

export const getUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select(
      "id, username, display_name, avatar_url, is_anonymous, " +
        "favourite_competition_id, favourite_team_id, fpl_manager_id",
    )
    .eq("id", user.id)
    .maybeSingle<Profile>();

  return data;
});
