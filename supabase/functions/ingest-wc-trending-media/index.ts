// ingest-wc-trending-media — pulls recent uploads from whitelisted World Cup
// YouTube channels (the official FIFA channel in v1) and writes them to
// wc_trending_media + wc_media_teams.
//
// Adapted from ingest-trending-media (EPL). Differences:
//   • The FIFA channel is neutral (no lens_team_id), so match attribution
//     parses BOTH nations from the title and matches a wc_matches fixture by
//     the (orientation-agnostic) nation pair within a date window — no
//     channel-team sanity check.
//   • Tight WC-2026 gate: only keep videos whose title reads as World Cup
//     content, published in the tournament window, excluding Women's / youth /
//     Club World Cup / esports. Match-attributed videos always pass.
//
// Invocation: POST /ingest-wc-trending-media[?channel=@FIFA][&max=50]
// Auth: the caller must send ONE of
//   x-ingest-secret: <INGEST_SECRET>
//   Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>  (backend run_live_pipeline)
// The anon key is NOT accepted (see ingest-trending-media).
// Reads YOUTUBE_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and
// INGEST_SECRET from env.

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

type Channel = {
  channel_id: string;
  display_name: string;
  kind: string;
  lens_wc_team_id: string | null;
};
type ParsedTitle = { home: string; away: string; homeScore: number | null; awayScore: number | null };
type Outcome = "upserted" | "skipped_not_wc" | "skipped_match_ambiguous" | "skipped_unparseable" | "error";
type ProcessResult = { outcome: Outcome; reason: string | null };

// Tournament window — anything before this on the FIFA channel is a retro /
// other-competition upload, not WC 2026.
const WC_PUBLISHED_FLOOR = "2026-06-01";

// ─── Parsing utilities (shared with the EPL ingester) ─────────────────────────
function isoDurationToSeconds(iso: string): number {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  return parseInt(m[1] ?? "0") * 3600 + parseInt(m[2] ?? "0") * 60 + parseInt(m[3] ?? "0");
}
function classifyAspect(durationSec: number): "9:16" | "16:9" {
  return durationSec <= 60 ? "9:16" : "16:9";
}
function classifyCategory(title: string, durationSec: number): string {
  const t = title.toLowerCase();
  if (durationSec <= 60) return "shorts";
  if (/\b(highlights?|full match|extended highlights)\b/.test(t)) return "highlights";
  if (/\b(interview|press conf(?:erence)?|presser|reaction)\b/.test(t)) return "interview";
  if (/\b(behind the scenes|bts|inside|training|matchday vlog)\b/.test(t)) return "behind_the_scenes";
  return "other";
}
/** Reject non-senior-men content FIFA also posts (Women's WC, youth, club, esports). */
function isExcluded(title: string): boolean {
  return /\b(women|u-?1[5789]|u-?2[01]|youth|futsal|beach|esports|efootball|club world cup|world cup qualif)/i.test(title);
}
const NON_RECAP_KEYWORDS = /\b(press\s+conf(?:erence)?|presser|preview|build[\s-]?up|matchday\s+live|live\s+stream|training\s+(?:session|recap)?|reaction|podcast)\b/i;

function parseMatchTitle(title: string): ParsedTitle | null {
  if (NON_RECAP_KEYWORDS.test(title)) return null;
  const segments = title.split(/[|–—-]\s|\s[|–—]/).map((s) => s.trim()).filter(Boolean);
  const segs = segments.length ? segments : [title];
  for (const seg of segs) {
    const cleaned = seg.replace(/^(?:extended\s+|match\s+)?highlights?\s*[:|]?\s*/i, "").trim();
    const a = cleaned.match(/^(.+?)\s+(\d+)\s*[-–]\s*(\d+)\s+(.+?)\s*$/);
    if (a) return { home: a[1].trim(), away: a[4].trim(), homeScore: +a[2], awayScore: +a[3] };
    const b = cleaned.match(/^(.+?)\s+vs?\s+(.+?)\s*\((\d+)\s*[-–]\s*(\d+)\)\s*$/i);
    if (b) return { home: b[1].trim(), away: b[2].trim(), homeScore: +b[3], awayScore: +b[4] };
    const c = cleaned.match(/^(.+?)\s+(\d)\s+(.+?)\s+(\d)\s*$/);
    if (c) return { home: c[1].trim(), away: c[3].trim(), homeScore: +c[2], awayScore: +c[4] };
  }
  if (/\bhighlights?\b/i.test(title)) {
    for (const seg of segs) {
      const cleaned = seg.replace(/^(?:extended\s+|match\s+)?highlights?\s*[:|]?\s*/i, "").trim();
      const d = cleaned.match(/^(.+?)\s+vs?\s+(.+?)\s*$/i);
      if (d && d[1].trim().length >= 2 && d[2].trim().length >= 2) {
        return { home: d[1].trim(), away: d[2].trim(), homeScore: null, awayScore: null };
      }
    }
  }
  return null;
}

// ─── YouTube Data API v3 (shared) ─────────────────────────────────────────────
const YT_BASE = "https://www.googleapis.com/youtube/v3";
async function ytFetch<T>(path: string, params: Record<string, string>, apiKey: string): Promise<T> {
  const url = new URL(`${YT_BASE}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("key", apiKey);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`YouTube ${path} ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json() as Promise<T>;
}
async function resolveChannel(handle: string, apiKey: string): Promise<{ uploadsPlaylistId: string }> {
  const cleanHandle = handle.startsWith("@") ? handle : `@${handle}`;
  type Resp = { items: Array<{ contentDetails: { relatedPlaylists: { uploads: string } } }> };
  const data = await ytFetch<Resp>("channels", { part: "contentDetails", forHandle: cleanHandle }, apiKey);
  if (!data.items?.length) throw new Error(`No channel for handle ${handle}`);
  return { uploadsPlaylistId: data.items[0].contentDetails.relatedPlaylists.uploads };
}
async function fetchRecentUploads(playlistId: string, apiKey: string, max: number): Promise<string[]> {
  type Resp = { items: Array<{ snippet: { resourceId: { videoId: string } } }> };
  const data = await ytFetch<Resp>("playlistItems", { part: "snippet", playlistId, maxResults: String(max) }, apiKey);
  return data.items.map((it) => it.snippet.resourceId.videoId);
}
type VideoDetail = {
  id: string;
  snippet: { title: string; description: string; publishedAt: string; thumbnails: Record<string, { url: string }> };
  contentDetails: { duration: string };
  statistics: { viewCount?: string };
  status: { privacyStatus: string };
};
async function fetchVideoDetails(videoIds: string[], apiKey: string): Promise<VideoDetail[]> {
  if (!videoIds.length) return [];
  type Resp = { items: VideoDetail[] };
  const data = await ytFetch<Resp>("videos", { part: "snippet,contentDetails,statistics,status", id: videoIds.join(",") }, apiKey);
  return data.items;
}

// ─── Nation aliasing ──────────────────────────────────────────────────────────
// YouTube-title nation-name variants → the canonical wc_teams.country_name.
const WC_MEDIA_ALIASES: Array<[string, string]> = [
  ["Republic of Korea", "South Korea"], ["Korea Republic", "South Korea"], ["Korea", "South Korea"],
  ["Czech Republic", "Czechia"],
  ["USA", "United States"], ["United States of America", "United States"], ["US", "United States"],
  ["IR Iran", "Iran"], ["Türkiye", "Turkey"], ["Côte d'Ivoire", "Ivory Coast"],
  ["Bosnia and Herzegovina", "Bosnia & Herzegovina"],
];

async function loadTeamAliases(sb: SupabaseClient): Promise<{ aliasMap: Map<string, string>; teamIds: Map<string, string> }> {
  const { data, error } = await sb.from("wc_teams").select("lens_wc_team_id, country_name");
  if (error) throw new Error(`loadTeamAliases: ${error.message}`);
  const aliasMap = new Map<string, string>(); // lowercase name → lens_wc_team_id
  const teamIds = new Map<string, string>();   // lens_wc_team_id → country_name
  for (const t of data ?? []) {
    aliasMap.set(t.country_name.toLowerCase(), t.lens_wc_team_id);
    teamIds.set(t.lens_wc_team_id, t.country_name);
  }
  for (const [alias, canonical] of WC_MEDIA_ALIASES) {
    const id = aliasMap.get(canonical.toLowerCase());
    if (id) aliasMap.set(alias.toLowerCase(), id);
  }
  return { aliasMap, teamIds };
}
function lookupTeamId(rawName: string, aliasMap: Map<string, string>): string | null {
  return aliasMap.get(rawName.toLowerCase().trim()) ?? null;
}

/** First known nation mentioned anywhere in the title (for non-match nation content). */
function firstNationInTitle(title: string, aliasMap: Map<string, string>): string | null {
  const lower = title.toLowerCase();
  let best: { id: string; idx: number } | null = null;
  for (const [name, id] of aliasMap) {
    const idx = lower.indexOf(name);
    if (idx >= 0 && (best === null || idx < best.idx)) best = { id, idx };
  }
  return best?.id ?? null;
}

// ─── Match attribution (orientation-agnostic nation pair + date window) ───────
async function attributeMatch(
  sb: SupabaseClient, homeId: string, awayId: string, publishedIso: string,
): Promise<{ matchId: string | null; ambiguous: boolean }> {
  const pub = new Date(publishedIso);
  const start = new Date(pub); start.setUTCDate(start.getUTCDate() - 10);
  const { data, error } = await sb
    .from("wc_matches")
    .select("lens_wc_match_id")
    .or(`and(home_team_id.eq.${homeId},away_team_id.eq.${awayId}),and(home_team_id.eq.${awayId},away_team_id.eq.${homeId})`)
    .gte("kickoff_utc", start.toISOString())
    .lte("kickoff_utc", new Date(pub.getTime() + 86400000).toISOString());
  if (error) throw new Error(`attributeMatch: ${error.message}`);
  if (!data?.length) return { matchId: null, ambiguous: false };
  if (data.length > 1) return { matchId: null, ambiguous: true };
  return { matchId: data[0].lens_wc_match_id, ambiguous: false };
}

// ─── Per-video processing ─────────────────────────────────────────────────────
async function processVideo(
  v: VideoDetail, channel: Channel, aliasMap: Map<string, string>, sb: SupabaseClient,
): Promise<ProcessResult> {
  const title = v.snippet.title;
  if (isExcluded(title)) return { outcome: "skipped_not_wc", reason: "excluded_category" };
  if (v.status.privacyStatus !== "public") return { outcome: "skipped_unparseable", reason: `privacy_${v.status.privacyStatus}` };
  const durationSec = isoDurationToSeconds(v.contentDetails.duration);
  if (durationSec === 0) return { outcome: "skipped_unparseable", reason: "no_duration_or_livestream" };

  // WC-2026 gate: published in the tournament window + reads as World Cup content.
  const inWindow = v.snippet.publishedAt >= WC_PUBLISHED_FLOOR;
  const isWcTitle = /\bworld cup\b/i.test(title) || /\bworld cup\b/i.test(v.snippet.description ?? "");

  // Match attribution
  let matchId: string | null = null;
  const attributedTeams: string[] = [];
  const parsed = parseMatchTitle(title);
  if (parsed) {
    const h = lookupTeamId(parsed.home, aliasMap);
    const a = lookupTeamId(parsed.away, aliasMap);
    if (h && a && h !== a) {
      const r = await attributeMatch(sb, h, a, v.snippet.publishedAt);
      if (r.ambiguous) return { outcome: "skipped_match_ambiguous", reason: "multiple_matches_in_window" };
      if (r.matchId) { matchId = r.matchId; attributedTeams.push(h, a); }
    }
  }

  // Non-match nation content: a single nation mentioned + clearly WC + in window.
  if (!matchId && inWindow && isWcTitle) {
    const nid = firstNationInTitle(title, aliasMap);
    if (nid) attributedTeams.push(nid);
  }

  // Keep rule: a real match highlight always; otherwise must be in-window WC content.
  if (!matchId && !(inWindow && isWcTitle)) {
    return { outcome: "skipped_not_wc", reason: "not_wc_2026" };
  }

  const thumb = v.snippet.thumbnails.maxres ?? v.snippet.thumbnails.standard
    ?? v.snippet.thumbnails.high ?? v.snippet.thumbnails.medium ?? v.snippet.thumbnails.default;
  if (!thumb) return { outcome: "skipped_unparseable", reason: "no_thumbnail" };

  const { data: mediaRow, error: mErr } = await sb
    .from("wc_trending_media")
    .upsert({
      youtube_id: v.id, title, description: v.snippet.description ?? "",
      thumbnail_url: thumb.url, published_at: v.snippet.publishedAt,
      duration_seconds: durationSec,
      view_count: v.statistics.viewCount ? parseInt(v.statistics.viewCount, 10) : 0,
      channel_id: channel.channel_id,
      category: classifyCategory(title, durationSec), aspect: classifyAspect(durationSec),
      match_id: matchId, updated_at: new Date().toISOString(),
    }, { onConflict: "youtube_id" })
    .select("id").single();
  if (mErr) return { outcome: "error", reason: `upsert_wc_trending_media: ${mErr.message}` };

  const uniqTeams = Array.from(new Set(attributedTeams));
  if (uniqTeams.length) {
    const { error: tErr } = await sb.from("wc_media_teams")
      .upsert(uniqTeams.map((id) => ({ media_id: mediaRow.id, lens_wc_team_id: id })),
        { onConflict: "media_id,lens_wc_team_id", ignoreDuplicates: true });
    if (tErr) return { outcome: "error", reason: `upsert_wc_media_teams: ${tErr.message}` };
  }
  return { outcome: "upserted", reason: matchId ? "match" : (uniqTeams.length ? "nation" : "general") };
}

// ─── Caller authentication (same as ingest-trending-media) ────────────────────
/** Constant-time string comparison (hash both, compare digests byte by byte). */
async function safeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}

/** Ingest secret or service-role key only; fails closed if neither is configured. */
async function isAuthorizedCaller(
  req: Request, ingestSecret: string | undefined, serviceKey: string | undefined,
): Promise<boolean> {
  const headerSecret = req.headers.get("x-ingest-secret");
  if (ingestSecret && headerSecret && await safeEqual(headerSecret, ingestSecret)) return true;
  const auth = req.headers.get("authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (serviceKey && bearer && await safeEqual(bearer, serviceKey)) return true;
  return false;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status, headers: { "content-type": "application/json" },
  });
}

// ─── Main handler ─────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  const startMs = Date.now();
  const apiKey = Deno.env.get("YOUTUBE_API_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const ingestSecret = Deno.env.get("INGEST_SECRET");

  if (req.method !== "POST") return jsonResponse({ ok: false, error: "method_not_allowed" }, 405);
  if (!(await isAuthorizedCaller(req, ingestSecret, serviceKey))) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401);
  }

  if (!apiKey || !supabaseUrl || !serviceKey) {
    return jsonResponse({ ok: false, error: "missing_env" }, 500);
  }
  const url = new URL(req.url);
  const onlyChannel = url.searchParams.get("channel");
  const maxPerChannel = parseInt(url.searchParams.get("max") ?? "50", 10);
  const sb = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const { data: channelsRaw, error: chErr } = await sb
    .from("wc_media_channels").select("channel_id, display_name, kind, lens_wc_team_id").eq("is_active", true);
  if (chErr) {
    console.error("load wc_media_channels failed:", chErr.message);
    return jsonResponse({ ok: false, error: "channels_query_failed" }, 500);
  }
  let channels = (channelsRaw ?? []) as Channel[];
  if (onlyChannel) channels = channels.filter((c) => c.channel_id === onlyChannel);
  if (!channels.length) return jsonResponse({ ok: false, error: "no_active_channels" }, 404);

  let aliasMap: Map<string, string>;
  try {
    ({ aliasMap } = await loadTeamAliases(sb));
  } catch (e) {
    console.error((e as Error).message);
    return jsonResponse({ ok: false, error: "team_aliases_query_failed" }, 500);
  }
  const summary: Record<string, number> = {};

  for (const channel of channels) {
    try {
      const { uploadsPlaylistId } = await resolveChannel(channel.channel_id, apiKey);
      const videoIds = await fetchRecentUploads(uploadsPlaylistId, apiKey, maxPerChannel);
      const details = await fetchVideoDetails(videoIds, apiKey);
      for (const v of details) {
        let result: ProcessResult;
        try { result = await processVideo(v, channel, aliasMap, sb); }
        catch (e) { result = { outcome: "error", reason: (e as Error).message }; }
        // Full error text goes to the service-only log; the response gets a generic count.
        const key = result.outcome === "error"
          ? "error"
          : (result.reason ? `${result.outcome}:${result.reason}` : result.outcome);
        summary[key] = (summary[key] ?? 0) + 1;
        await sb.from("wc_media_ingest_log").insert({
          youtube_id: v.id, channel_id: channel.channel_id, title: v.snippet.title,
          outcome: result.outcome, reason: result.reason,
        });
      }
    } catch (e) {
      summary["error:channel_level"] = (summary["error:channel_level"] ?? 0) + 1;
      await sb.from("wc_media_ingest_log").insert({
        youtube_id: "", channel_id: channel.channel_id, title: null, outcome: "error",
        reason: `channel_level: ${(e as Error).message}`,
      });
    }
  }

  return jsonResponse({ ok: true, duration_ms: Date.now() - startMs, summary });
});
