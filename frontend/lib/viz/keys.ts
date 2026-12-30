import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/* ═══════════════════════════════════════════════════════════
   API keys: one per creator, for the API and the MCP connector
   (migration 0175, docs/VIZ_API_MCP_PLAN.md 3.5). Only a hash is stored;
   the key is shown once, when it is made.
   ═══════════════════════════════════════════════════════════ */

/** Calls per account per day, across every key and surface. Enough for a
 *  creator's day; a paid tier can raise it later. */
export const DAILY_LIMIT = 100;

export type Surface = "api" | "image" | "mcp";

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** `fs_` + 32 random bytes, base64url: 46 characters, URL-safe, so it can
 *  sit in a connector URL as it is. */
export function generateKey(): { key: string; hash: string; prefix: string } {
  const key = `fs_${randomBytes(32).toString("base64url")}`;
  return { key, hash: hashKey(key), prefix: key.slice(0, 7) };
}

/** The key a request carries: `Authorization: Bearer fs_...` only. A key
 *  in a query string ends up in logs, browser history and pasted links, so
 *  it is not accepted; image links are signed instead (sign.ts). */
export function keyFromRequest(request: Request): string | null {
  const auth = request.headers.get("authorization");
  return auth?.match(/^Bearer\s+(fs_[A-Za-z0-9_-]{20,80})$/i)?.[1] ?? null;
}

export type KeyCheck =
  | { ok: true; keyId: string }
  | { ok: false; status: 401 | 429; error: string };

/** Check a key and count the call, in one database round trip. */
export async function checkKey(key: string | null, surface: Surface, viz: string): Promise<KeyCheck> {
  if (!key) {
    return { ok: false, status: 401, error: "An API key is required. Get yours at https://www.flickstat.com/account." };
  }
  const { data, error } = await createAdminClient().rpc("use_api_key", {
    p_key_hash: hashKey(key),
    p_surface: surface,
    p_viz: viz,
    p_daily_limit: DAILY_LIMIT,
  });
  const row = (data as { key_id: string; allowed: boolean; used_today: number }[] | null)?.[0];
  if (error || !row) {
    return { ok: false, status: 401, error: "That API key is not valid. Get a new one at https://www.flickstat.com/account." };
  }
  if (!row.allowed) {
    return { ok: false, status: 429, error: `Daily limit of ${DAILY_LIMIT} calls reached. It resets at midnight UTC.` };
  }
  return { ok: true, keyId: row.key_id };
}

export interface ApiKeyInfo {
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export async function getLiveKeyInfo(userId: string): Promise<ApiKeyInfo | null> {
  const { data } = await createAdminClient()
    .from("api_keys")
    .select("key_prefix, created_at, last_used_at")
    .eq("user_id", userId)
    .is("revoked_at", null)
    .maybeSingle();
  return data ? { prefix: data.key_prefix, createdAt: data.created_at, lastUsedAt: data.last_used_at } : null;
}

/** New keys an account may make per day. The daily call limit is per
 *  account (0177), so regenerating gains nothing; this only stops a script
 *  filling the table. */
export const KEYS_PER_DAY = 10;

export class KeyLimitError extends Error {}

/** Revoke the user's live key (if any) and make a new one. */
export async function issueKey(userId: string): Promise<string> {
  const db = createAdminClient();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db
    .from("api_keys")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  if ((count ?? 0) >= KEYS_PER_DAY) throw new KeyLimitError();
  const { error: revokeError } = await db
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("revoked_at", null);
  if (revokeError) throw new Error(revokeError.message);
  const { key, hash, prefix } = generateKey();
  const { error } = await db.from("api_keys").insert({ user_id: userId, key_hash: hash, key_prefix: prefix });
  if (error) throw new Error(error.message);
  return key;
}
