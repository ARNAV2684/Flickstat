// ingest-trending-media — pulls recent uploads from whitelisted YouTube
// channels and writes them to trending_media + media_teams.
//
// Invocation:
//   POST /ingest-trending-media           → process all active channels
//   POST /ingest-trending-media?channel=@LiverpoolFC  → one channel only
//
// Auth: the caller must send ONE of
//   x-ingest-secret: <INGEST_SECRET>                 (pg_cron job)
//   Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
// The anon key is NOT accepted: it is public, and this function writes with
// the service role and spends the YouTube API quota.
//
// Reads YOUTUBE_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and
// INGEST_SECRET from env.

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

// ─────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────

type Channel = {
  channel_id: string;
  display_name: string;
  kind: "team_official" | "league_official" | "competition_official";
  lens_team_id: string | null;
};

type ParsedTitle = {
  home: string;
  away: string;
  // null when the title is a scoreless Format D recap. Attribution
  // then falls back to teams+date (still deterministic within a
  // 5-day window since clubs only play each other twice/season).
  homeScore: number | null;
  awayScore: number | null;
};

type Outcome =
  | "upserted"
  | "skipped_match_ambiguous"
  | "skipped_no_team"
  | "skipped_unparseable"
  | "error";

type ProcessResult = { outcome: Outcome; reason: string | null };

// ─────────────────────────────────────────────────────────
// Parsing utilities
// ─────────────────────────────────────────────────────────

/** Convert ISO-8601 duration (e.g. "PT1H23M45S") to seconds. */
function isoDurationToSeconds(iso: string): number {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  return (parseInt(m[1] ?? "0") * 3600) + (parseInt(m[2] ?? "0") * 60) + parseInt(m[3] ?? "0");
}

/** YouTube Shorts ≤ 60s → 9:16, else 16:9. */
function classifyAspect(durationSec: number): "9:16" | "16:9" {
  return durationSec <= 60 ? "9:16" : "16:9";
}

/** Classify into one of the trending_media.category enum values. */
function classifyCategory(title: string, durationSec: number): string {
  const t = title.toLowerCase();
  if (durationSec <= 60) return "shorts";
  if (/\b(highlights?|full match|extended highlights)\b/.test(t)) return "highlights";
  if (/\b(interview|press conf(?:erence)?|presser|reaction)\b/.test(t)) return "interview";
  if (/\b(behind the scenes|bts|inside|training|matchday vlog)\b/.test(t)) return "behind_the_scenes";
  return "other";
}

/**
 * Reject non-first-team content. The trailing `s?` matters: titles like
 * "U21s" / "U18s" wouldn't match a bare `\bu21\b` because the `s` is a
 * word char and breaks the boundary. PDL = Premier Development League
 * (the official U21 league) — surfaces on Man Utd / Forest channels.
 */
function isNonFirstTeam(title: string): boolean {
  return /\b(women|fcw|wfc|u(?:1[678]|2[01])s?|academy|youth|reserves|pdl)\b/i.test(title);
}

/** Heuristic for paywalled member content based on title/description. */
function isMembersOnlyMarker(title: string, description: string): boolean {
  return /\bmembers[ -]?only\b/i.test(title) || /\bmembers[ -]?only\b/i.test(description);
}

/**
 * Parse a highlight-style title into home/away teams + score.
 *
 * Previous version required "highlights" keyword somewhere in the title.
 * That blocked many legitimate match recaps that use action-describing
 * titles instead — e.g. Bournemouth's
 *   "Rayan scores AGAIN in huge win as both teams down to ten men | Fulham 0-1 AFC Bournemouth"
 * Replaced with a NEGATIVE gate: reject titles containing obvious
 * non-match-recap content (press conference, preview, training, etc.).
 * Everything else falls through to the score-pattern parser, with the
 * three-check attribution + channel-team sanity check downstream
 * providing the final safety net.
 *
 * Four formats handled (different clubs use different conventions):
 *   Format A: "<Home> <h>-<a> <Away>"        (Liverpool, Bournemouth, …)
 *   Format B: "<Home> vs <Away> (<h>-<a>)"   (Arsenal style)
 *   Format C: "<Home> <h> <Away> <a>"        (Newcastle — no dash)
 *   Format D: "<Home> v|vs <Away>"           (Burnley, Brighton, Man Utd — no score)
 *
 * Format D requires the title to contain "highlights" — without that
 * gate, every "X v Y" trivia title would attempt attribution and the
 * false-positive surface explodes. Attribution for Format D drops the
 * score check; teams+date in a 5-day window is enough since two PL
 * teams play each other at most twice per season (months apart).
 */
const NON_RECAP_KEYWORDS = /\b(press\s+conf(?:erence)?|presser|preview|build[\s-]?up|matchday\s+live|live\s+stream|training\s+(?:session|recap)?|reaction|podcast|interview)\b/i;

function parseMatchTitle(title: string): ParsedTitle | null {
  if (NON_RECAP_KEYWORDS.test(title)) return null;

  const segments = title.split("|").map((s) => s.trim()).filter((s) => s.length > 0);

  for (const seg of segments) {
    const cleaned = seg.replace(/^(?:extended\s+|match\s+)?highlights?\s*[:|]?\s*/i, "").trim();

    // Format A: "<Home> <h>-<a> <Away>"
    const a = cleaned.match(/^(.+?)\s+(\d+)\s*[-–]\s*(\d+)\s+(.+?)\s*$/);
    if (a) {
      return {
        home: a[1].trim(),
        away: a[4].trim(),
        homeScore: parseInt(a[2], 10),
        awayScore: parseInt(a[3], 10),
      };
    }

    // Format B: "<Home> vs <Away> (<h>-<a>)"
    const b = cleaned.match(/^(.+?)\s+vs\s+(.+?)\s*\((\d+)\s*[-–]\s*(\d+)\)\s*$/i);
    if (b) {
      return {
        home: b[1].trim(),
        away: b[2].trim(),
        homeScore: parseInt(b[3], 10),
        awayScore: parseInt(b[4], 10),
      };
    }

    // Format C: "<Home> <h> <Away> <a>" (no dash — Newcastle style)
    // Capped at single-digit scores to avoid mis-matching on titles
    // like "Top 3 in May 2026" (4-digit "score") and to keep the
    // false-positive surface tight. Football scores almost never
    // exceed 9 per side; team lookup is the final safety net anyway.
    const c = cleaned.match(/^(.+?)\s+(\d)\s+(.+?)\s+(\d)\s*$/);
    if (c) {
      return {
        home: c[1].trim(),
        away: c[3].trim(),
        homeScore: parseInt(c[2], 10),
        awayScore: parseInt(c[4], 10),
      };
    }
  }

  // Format D fallback (scoreless): "<Home> v|vs <Away>". Only attempt
  // when the title literally contains the word "highlights" — without
  // that gate, harmless "X vs Y" titles (debates, polls, retrospectives)
  // would all try to attribute. Run on EACH segment; allow the segment
  // to be "<text> v <text>" with no other words around the v/vs.
  if (/\bhighlights?\b/i.test(title)) {
    for (const seg of segments) {
      const cleaned = seg.replace(/^(?:extended\s+|match\s+)?highlights?\s*[:|]?\s*/i, "").trim();
      const d = cleaned.match(/^(.+?)\s+vs?\s+(.+?)\s*$/i);
      if (d) {
        const home = d[1].trim();
        const away = d[2].trim();
        // Reject if either side is a single character — guards against
        // "I" / "u" matches and other punctuation noise.
        if (home.length >= 2 && away.length >= 2) {
          return { home, away, homeScore: null, awayScore: null };
        }
      }
    }
  }

  return null;
}

// ─────────────────────────────────────────────────────────
// YouTube Data API v3
// ─────────────────────────────────────────────────────────

const YT_BASE = "https://www.googleapis.com/youtube/v3";

async function ytFetch<T>(path: string, params: Record<string, string>, apiKey: string): Promise<T> {
  const url = new URL(`${YT_BASE}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("key", apiKey);
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`YouTube ${path} ${res.status}: ${body.slice(0, 300)}`);
  }
  return res.json() as Promise<T>;
}

/** Resolve @handle → channel id + uploads playlist id. */
async function resolveChannel(handle: string, apiKey: string): Promise<{ channelId: string; uploadsPlaylistId: string }> {
  const cleanHandle = handle.startsWith("@") ? handle : `@${handle}`;
  type Resp = { items: Array<{ id: string; contentDetails: { relatedPlaylists: { uploads: string } } }> };
  const data = await ytFetch<Resp>("channels", {
    part: "contentDetails",
    forHandle: cleanHandle,
  }, apiKey);
  if (!data.items?.length) throw new Error(`No channel for handle ${handle}`);
  return {
    channelId: data.items[0].id,
    uploadsPlaylistId: data.items[0].contentDetails.relatedPlaylists.uploads,
  };
}

/** Fetch newest video IDs from an uploads playlist (up to maxResults). */
async function fetchRecentUploads(playlistId: string, apiKey: string, max: number): Promise<string[]> {
  type Resp = { items: Array<{ snippet: { resourceId: { videoId: string } } }> };
  const data = await ytFetch<Resp>("playlistItems", {
    part: "snippet",
    playlistId,
    maxResults: String(max),
  }, apiKey);
  return data.items.map((it) => it.snippet.resourceId.videoId);
}

type VideoDetail = {
  id: string;
  snippet: { title: string; description: string; publishedAt: string; channelId: string; thumbnails: Record<string, { url: string }> };
  contentDetails: { duration: string };
  statistics: { viewCount?: string };
  status: { privacyStatus: string; embeddable: boolean };
};

/** Batch-fetch full metadata for up to 50 video IDs in one call. */
async function fetchVideoDetails(videoIds: string[], apiKey: string): Promise<VideoDetail[]> {
  if (!videoIds.length) return [];
  type Resp = { items: VideoDetail[] };
  const data = await ytFetch<Resp>("videos", {
    part: "snippet,contentDetails,statistics,status",
    id: videoIds.join(","),
  }, apiKey);
  return data.items;
}

// ─────────────────────────────────────────────────────────
// Match attribution
// ─────────────────────────────────────────────────────────

/**
 * Find a team's lens_team_id by name, tolerating provider-name variants.
 * aliasMap key is the lowercased team name; value is lens_team_id.
 */
function lookupTeamId(rawName: string, aliasMap: Map<string, string>): string | null {
  const key = rawName.toLowerCase().trim();
  return aliasMap.get(key) ?? null;
}

/**
 * Media-specific short-name aliases not present in team_external_ids.
 * Maps the short form (as it appears in YouTube titles) to the canonical
 * team `name` in the teams table.
 */
const MEDIA_ALIASES: Array<[string, string]> = [
  ["Spurs", "Tottenham Hotspur"],
];

/** Build a Map<lowercase_name, lens_team_id> from teams + team_external_ids. */
async function loadTeamAliases(sb: SupabaseClient): Promise<{
  aliasMap: Map<string, string>;
  teamNames: Map<string, string[]>;
}> {
  const { data, error } = await sb
    .from("teams")
    .select("lens_team_id, name, team_external_ids(provider_name)");
  if (error) throw new Error(`loadTeamAliases: ${error.message}`);
  const aliasMap = new Map<string, string>();
  const teamNames = new Map<string, string[]>();
  for (const t of data ?? []) {
    const names = new Set<string>([t.name]);
    aliasMap.set(t.name.toLowerCase(), t.lens_team_id);
    const externals = (t.team_external_ids ?? []) as Array<{ provider_name: string | null }>;
    for (const ext of externals) {
      if (ext.provider_name) {
        names.add(ext.provider_name);
        aliasMap.set(ext.provider_name.toLowerCase(), t.lens_team_id);
      }
    }
    teamNames.set(t.lens_team_id, Array.from(names));
  }
  // Apply media-specific overrides on top of the DB-derived aliases.
  for (const [alias, canonicalName] of MEDIA_ALIASES) {
    const id = aliasMap.get(canonicalName.toLowerCase());
    if (!id) continue;
    aliasMap.set(alias.toLowerCase(), id);
    const list = teamNames.get(id) ?? [];
    if (!list.includes(alias)) list.push(alias);
    teamNames.set(id, list);
  }
  return { aliasMap, teamNames };
}

/**
 * Match attribution. Belt-and-suspenders Premier League filter.
 *
 * When homeScore/awayScore are both non-null (Formats A/B/C), the full
 * three-check is applied: teams + scores + 5-day date window.
 * When both are null (Format D — scoreless title), drop the score check.
 * Teams + date in a 5-day window is still deterministic since two PL
 * clubs play each other twice per season, months apart.
 */
async function attributeMatch(
  sb: SupabaseClient,
  homeTeamId: string,
  awayTeamId: string,
  homeAliases: string[],
  awayAliases: string[],
  homeScore: number | null,
  awayScore: number | null,
  publishedAtIso: string,
): Promise<{ matchId: string | null; ambiguous: boolean }> {
  const publishedAt = new Date(publishedAtIso);
  const windowStart = new Date(publishedAt);
  windowStart.setUTCDate(windowStart.getUTCDate() - 5);
  const start = windowStart.toISOString().slice(0, 10);
  const end = publishedAt.toISOString().slice(0, 10);

  let q = sb
    .from("matches")
    .select("lens_match_id")
    .eq("competition", "Premier League")
    .in("home_team", homeAliases)
    .in("away_team", awayAliases)
    .gte("match_date", start)
    .lte("match_date", end);
  if (homeScore !== null && awayScore !== null) {
    q = q.eq("home_score", homeScore).eq("away_score", awayScore);
  }
  const { data, error } = await q;

  if (error) throw new Error(`attributeMatch: ${error.message}`);
  if (!data?.length) return { matchId: null, ambiguous: false };
  if (data.length > 1) return { matchId: null, ambiguous: true };
  return { matchId: data[0].lens_match_id, ambiguous: false };
}

// ─────────────────────────────────────────────────────────
// Per-video processing
// ─────────────────────────────────────────────────────────

async function processVideo(
  v: VideoDetail,
  channel: Channel,
  aliasMap: Map<string, string>,
  teamNames: Map<string, string[]>,
  sb: SupabaseClient,
): Promise<ProcessResult> {
  const title = v.snippet.title;
  const description = v.snippet.description ?? "";

  // Filter 1: non-first-team content (Women, U21, Academy, etc.)
  if (isNonFirstTeam(title)) {
    return { outcome: "skipped_unparseable", reason: "non_first_team_filter" };
  }

  // Filter 2: members-only / paywalled.
  // We deliberately do NOT check status.embeddable — that's about iframe
  // embedding (which we don't use; we link out to YouTube). Several PL
  // clubs (Liverpool, Newcastle, …) disable embedding on their public
  // highlights for SEO/views, so blocking on embeddable would silently
  // drop a huge share of real match content.
  if (isMembersOnlyMarker(title, description)) {
    return { outcome: "skipped_unparseable", reason: "members_only" };
  }

  // Filter 3: must be public
  if (v.status.privacyStatus !== "public") {
    return { outcome: "skipped_unparseable", reason: `privacy_${v.status.privacyStatus}` };
  }

  const durationSec = isoDurationToSeconds(v.contentDetails.duration);
  // duration=0 is a livestream or unprocessed upload — skip
  if (durationSec === 0) {
    return { outcome: "skipped_unparseable", reason: "no_duration_or_livestream" };
  }
  const category = classifyCategory(title, durationSec);
  const aspect = classifyAspect(durationSec);

  // Pick highest-quality thumbnail available
  const thumb = v.snippet.thumbnails.maxres
    ?? v.snippet.thumbnails.standard
    ?? v.snippet.thumbnails.high
    ?? v.snippet.thumbnails.medium
    ?? v.snippet.thumbnails.default;
  if (!thumb) {
    return { outcome: "skipped_unparseable", reason: "no_thumbnail" };
  }

  // ── Attribution: which teams does this video relate to?
  // The channel's own team is always one. Match attribution may add the opponent.
  let opponentTeamId: string | null = null;
  let matchId: string | null = null;
  let attributionReason: string | null = null;

  const parsed = parseMatchTitle(title);
  if (parsed && channel.lens_team_id) {
    const homeId = lookupTeamId(parsed.home, aliasMap);
    const awayId = lookupTeamId(parsed.away, aliasMap);
    if (!homeId || !awayId) {
      attributionReason = "team_alias_unknown";
    } else if (homeId === awayId) {
      attributionReason = "home_equals_away";
    } else {
      // Channel's team must be one side of the match — sanity check
      if (channel.lens_team_id !== homeId && channel.lens_team_id !== awayId) {
        attributionReason = "channel_team_not_in_match";
      } else {
        opponentTeamId = channel.lens_team_id === homeId ? awayId : homeId;
        const r = await attributeMatch(
          sb,
          homeId, awayId,
          teamNames.get(homeId) ?? [],
          teamNames.get(awayId) ?? [],
          parsed.homeScore, parsed.awayScore,
          v.snippet.publishedAt,
        );
        if (r.ambiguous) {
          return { outcome: "skipped_match_ambiguous", reason: "multiple_matches_in_window" };
        }
        matchId = r.matchId;
        attributionReason = matchId ? null : "no_pl_match_in_window";
      }
    }
  } else if (!parsed) {
    attributionReason = "title_no_score_pattern";
  }

  // ── Upsert trending_media (returns the row id we'll need for junctions)
  const { data: mediaRow, error: mErr } = await sb
    .from("trending_media")
    .upsert({
      youtube_id: v.id,
      title,
      description,
      thumbnail_url: thumb.url,
      published_at: v.snippet.publishedAt,
      duration_seconds: durationSec,
      view_count: v.statistics.viewCount ? parseInt(v.statistics.viewCount, 10) : 0,
      channel_id: channel.channel_id,
      category,
      aspect,
      match_id: matchId,
      updated_at: new Date().toISOString(),
    }, { onConflict: "youtube_id" })
    .select("id")
    .single();
  if (mErr) {
    return { outcome: "error", reason: `upsert_trending_media: ${mErr.message}` };
  }

  // ── Upsert media_teams: always the channel's team, plus opponent if attributed
  const teamRows: Array<{ media_id: string; lens_team_id: string }> = [];
  if (channel.lens_team_id) {
    teamRows.push({ media_id: mediaRow.id, lens_team_id: channel.lens_team_id });
  }
  if (opponentTeamId) {
    teamRows.push({ media_id: mediaRow.id, lens_team_id: opponentTeamId });
  }
  if (teamRows.length) {
    const { error: tErr } = await sb
      .from("media_teams")
      .upsert(teamRows, { onConflict: "media_id,lens_team_id", ignoreDuplicates: true });
    if (tErr) {
      return { outcome: "error", reason: `upsert_media_teams: ${tErr.message}` };
    }
  } else {
    // No channel team and no attribution — video is stored but unattributed.
    return { outcome: "skipped_no_team", reason: "no_attributable_team" };
  }

  return { outcome: "upserted", reason: attributionReason };
}

// ─────────────────────────────────────────────────────────
// Caller authentication
// ─────────────────────────────────────────────────────────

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

/**
 * Accept only the dedicated ingest secret or the service-role key. Fails
 * closed when neither is configured, so a missing env var never opens the
 * function to anon-key callers.
 */
async function isAuthorizedCaller(
  req: Request,
  ingestSecret: string | undefined,
  serviceKey: string | undefined,
): Promise<boolean> {
  const headerSecret = req.headers.get("x-ingest-secret");
  if (ingestSecret && headerSecret && await safeEqual(headerSecret, ingestSecret)) {
    return true;
  }
  const auth = req.headers.get("authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (serviceKey && bearer && await safeEqual(bearer, serviceKey)) {
    return true;
  }
  return false;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "content-type": "application/json" },
  });
}

// ─────────────────────────────────────────────────────────
// Main handler
// ─────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  const startMs = Date.now();
  const apiKey = Deno.env.get("YOUTUBE_API_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const ingestSecret = Deno.env.get("INGEST_SECRET");

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "method_not_allowed" }, 405);
  }
  if (!(await isAuthorizedCaller(req, ingestSecret, serviceKey))) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401);
  }

  if (!apiKey || !supabaseUrl || !serviceKey) {
    return new Response(
      JSON.stringify({ ok: false, error: "missing_env" }),
      { status: 500, headers: { "content-type": "application/json" } },
    );
  }

  const url = new URL(req.url);
  const onlyChannel = url.searchParams.get("channel");
  const maxPerChannel = parseInt(url.searchParams.get("max") ?? "50", 10);

  const sb = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  // 1. Load channels + team aliases
  const { data: channelsRaw, error: chErr } = await sb
    .from("media_channels")
    .select("channel_id, display_name, kind, lens_team_id")
    .eq("is_active", true);
  if (chErr) {
    console.error("load media_channels failed:", chErr.message);
    return jsonResponse({ ok: false, error: "channels_query_failed" }, 500);
  }
  let channels = (channelsRaw ?? []) as Channel[];
  if (onlyChannel) channels = channels.filter((c) => c.channel_id === onlyChannel);
  if (!channels.length) {
    return jsonResponse({ ok: false, error: "no_active_channels" }, 404);
  }

  let aliasMap: Map<string, string>;
  let teamNames: Map<string, string[]>;
  try {
    ({ aliasMap, teamNames } = await loadTeamAliases(sb));
  } catch (e) {
    console.error((e as Error).message);
    return jsonResponse({ ok: false, error: "team_aliases_query_failed" }, 500);
  }

  // 2. Process each channel
  const summary: Record<string, number> = {};
  const channelReports: Array<{ channel_id: string; processed: number; outcomes: Record<string, number> }> = [];

  for (const channel of channels) {
    const report: Record<string, number> = {};
    let processed = 0;

    try {
      const { uploadsPlaylistId } = await resolveChannel(channel.channel_id, apiKey);
      const videoIds = await fetchRecentUploads(uploadsPlaylistId, apiKey, maxPerChannel);
      const details = await fetchVideoDetails(videoIds, apiKey);

      for (const v of details) {
        processed++;
        let result: ProcessResult;
        try {
          result = await processVideo(v, channel, aliasMap, teamNames, sb);
        } catch (e) {
          result = { outcome: "error", reason: (e as Error).message };
        }
        // Error reasons can carry raw DB / YouTube error text: keep them in the
        // service-only ingest log, and report only a generic "error" count.
        const key = result.outcome === "error"
          ? "error"
          : (result.reason ? `${result.outcome}:${result.reason}` : result.outcome);
        report[key] = (report[key] ?? 0) + 1;
        summary[key] = (summary[key] ?? 0) + 1;
        // Log every outcome (with full reason) for debugging
        await sb.from("media_ingest_log").insert({
          youtube_id: v.id,
          channel_id: channel.channel_id,
          title: v.snippet.title,
          outcome: result.outcome,
          reason: result.reason,
        });
      }
    } catch (e) {
      const msg = (e as Error).message;
      report["error:channel_level"] = (report["error:channel_level"] ?? 0) + 1;
      summary["error:channel_level"] = (summary["error:channel_level"] ?? 0) + 1;
      await sb.from("media_ingest_log").insert({
        youtube_id: "",
        channel_id: channel.channel_id,
        title: null,
        outcome: "error",
        reason: `channel_level: ${msg}`,
      });
    }

    channelReports.push({ channel_id: channel.channel_id, processed, outcomes: report });
  }

  return jsonResponse({
    ok: true,
    duration_ms: Date.now() - startMs,
    channels: channelReports,
    summary,
  });
});
