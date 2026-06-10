import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * BSD live webhook receiver — CAPTURE FIRST.
 *
 * BSD pushes live odds + key match events here. Because we don't yet have BSD's
 * exact payload schema documented, this endpoint stores every delivery RAW into
 * wc_webhook_events and does best-effort extraction of a few common fields. The
 * A2 processor (separate) promotes WC-match deliveries into the live tables; a
 * non-WC delivery (e.g. a friendly used for testing) is captured here but never
 * reaches wc_live_snapshots / wc_odds_snapshots.
 *
 * Register with BSD as:
 *   https://www.flickstat.com/api/bsd/webhook?secret=<BSD_WEBHOOK_SECRET>
 * (BSD may instead support a custom header or Bearer token — all three are
 * accepted below, so whatever it offers will work.)
 *
 * Auth: if BSD_WEBHOOK_SECRET is set, a matching secret is REQUIRED. If it's
 * unset, deliveries are accepted but flagged (lets us capture the first friendly
 * before auth is finalised) — MUST be set before real WC matches.
 *
 * Webhooks need a fast 200 or the provider retries, so we do the minimum:
 * verify, insert raw, return.
 */

// Run on the Node runtime (service-role client needs it) and never cache.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function presentedSecret(req: NextRequest): string | null {
  const url = new URL(req.url);
  const q = url.searchParams.get("secret");
  if (q) return q;
  const header = req.headers.get("x-webhook-secret");
  if (header) return header;
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  return null;
}

/** Pull a value from the first key that exists (case-insensitive-ish, common shapes). */
function firstOf(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (obj[k] != null) return obj[k];
  }
  return undefined;
}

function bestEffortFields(payload: unknown): {
  eventKind: string | null;
  bsdEventId: number | null;
  deliveryId: string | null;
} {
  let eventKind: string | null = null;
  let bsdEventId: number | null = null;
  let deliveryId: string | null = null;

  if (payload && typeof payload === "object") {
    const o = payload as Record<string, unknown>;
    const kind = firstOf(o, ["type", "event", "event_type", "kind", "topic"]);
    if (typeof kind === "string") eventKind = kind;

    // event/match id can be top-level or nested under event/match/data
    const idRaw =
      firstOf(o, ["event_id", "match_id", "eventId", "matchId", "id", "fixture_id"]) ??
      (() => {
        for (const nest of ["event", "match", "data", "fixture"]) {
          const n = o[nest];
          if (n && typeof n === "object") {
            const v = firstOf(n as Record<string, unknown>, [
              "event_id", "match_id", "id", "eventId", "matchId",
            ]);
            if (v != null) return v;
          }
        }
        return undefined;
      })();
    if (idRaw != null) {
      const n = Number(idRaw);
      if (Number.isFinite(n)) bsdEventId = n;
    }

    const del = firstOf(o, ["delivery_id", "deliveryId", "message_id", "messageId", "uuid"]);
    if (typeof del === "string") deliveryId = del;
    else if (typeof del === "number") deliveryId = String(del);
  }
  return { eventKind, bsdEventId, deliveryId };
}

// Some providers verify the endpoint with a GET challenge — echo it.
export async function GET(request: NextRequest) {
  const challenge = new URL(request.url).searchParams.get("challenge");
  if (challenge) return new NextResponse(challenge, { status: 200 });
  return NextResponse.json({ ok: true, endpoint: "bsd-webhook" });
}

export async function POST(request: NextRequest) {
  const configured = process.env.BSD_WEBHOOK_SECRET;
  const presented = presentedSecret(request);
  let authNote: string | null = null;

  if (configured) {
    if (presented !== configured) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else {
    authNote = "BSD_WEBHOOK_SECRET not set — accepted unauthenticated (configure before WC).";
  }

  // Read the body defensively: parse JSON if we can, else keep the raw text.
  const rawText = await request.text();
  let payload: unknown;
  try {
    payload = rawText ? JSON.parse(rawText) : {};
  } catch {
    payload = { _unparsed_text: rawText };
  }

  const { eventKind, bsdEventId, deliveryId } = bestEffortFields(payload);

  // Capture a few headers useful for reverse-engineering BSD's format/signature.
  const headers: Record<string, string> = {};
  for (const h of [
    "content-type", "user-agent", "x-bsd-signature", "x-signature",
    "x-webhook-signature", "x-event-type", "x-delivery-id",
  ]) {
    const v = request.headers.get(h);
    if (v) headers[h] = v;
  }

  try {
    const admin = createAdminClient();
    const { error } = await admin.from("wc_webhook_events").insert({
      source: "bsd",
      event_kind: eventKind,
      bsd_event_id: bsdEventId,
      delivery_id: deliveryId,
      payload,
      headers,
      process_note: authNote,
    });
    // A duplicate delivery_id is a benign redelivery — ack it as success.
    if (error && !error.message.toLowerCase().includes("duplicate")) {
      // Log but still 200: failing here would make BSD retry forever on a
      // persistent error. We have the row count + logs to detect drops.
      console.error("[bsd-webhook] insert failed:", error.message);
      return NextResponse.json({ ok: false, stored: false }, { status: 200 });
    }
  } catch (e) {
    console.error("[bsd-webhook] handler error:", e);
    return NextResponse.json({ ok: false, stored: false }, { status: 200 });
  }

  return NextResponse.json({ ok: true, stored: true });
}
