import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/* ═══════════════════════════════════════════════════════════
   Signed image links. The API and the connector hand back an image_url a
   creator can paste anywhere: a post, an <img>, a newsletter. It must not
   carry their key, or publishing the link would publish the key, and anyone
   could spend their daily limit on any endpoint.

   So the link carries a signature instead: an HMAC over exactly this card,
   this entity and these filters. It opens that one image and nothing else;
   change any filter and it fails. It is not counted against the creator's
   limit (they spent the call that made it) and, since it can only ever be
   one image, a shared cache may hold it.

   The secret is VIZ_SIGNING_SECRET, or failing that one derived from the
   service-role key, which is server-only already. Rotating either revokes
   every link ever handed out.
   ═══════════════════════════════════════════════════════════ */

function secret(): string {
  const own = process.env.VIZ_SIGNING_SECRET;
  if (own) return own;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!service) throw new Error("No signing secret: set VIZ_SIGNING_SECRET or SUPABASE_SERVICE_ROLE_KEY.");
  return createHmac("sha256", service).update("flickstat viz image links v1").digest("hex");
}

/** The card, entity and filters in one fixed order, so the same image always
 *  signs the same way. `size` is not signed: either size of the same card is
 *  the same card. */
function canonical(viz: string, slug: string, params: Record<string, string>): string {
  const p = Object.keys(params)
    .filter((k) => k !== "size" && k !== "sig")
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return `${viz}\n${slug}\n${p}`;
}

export function signImage(viz: string, slug: string, params: Record<string, string>): string {
  return createHmac("sha256", secret()).update(canonical(viz, slug, params)).digest("base64url").slice(0, 32);
}

export function verifyImage(viz: string, slug: string, params: Record<string, string>, sig: string | null): boolean {
  if (!sig || !/^[A-Za-z0-9_-]{32}$/.test(sig)) return false;
  const want = Buffer.from(signImage(viz, slug, params));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** The header the renderer sends to our own origin, so the firewall can let
 *  it past Bot Protection on /embed. Null when no secret is configured (local
 *  development, where there is no firewall). */
export function renderBypassToken(): string | null {
  return process.env.VIZ_RENDER_BYPASS_SECRET || null;
}
