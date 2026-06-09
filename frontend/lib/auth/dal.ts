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
    .select("id, username, display_name, avatar_url, is_anonymous")
    .eq("id", user.id)
    .maybeSingle<Profile>();

  return data;
});
