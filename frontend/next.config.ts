import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  /* Pin the workspace root to THIS app. A stray package-lock.json in the
     user's home dir makes Turbopack infer the wrong root and resolve
     node_modules from there (breaking dev with "Can't resolve ..." for
     packages that are actually installed here). Pinning the root fixes it. */
  turbopack: {
    root: path.join(__dirname),
  },

  /* Enable Next.js 16 Cache Components + 'use cache' directive.
     Supabase client keeps cache:'no-store' (prevents POST body dedup bugs),
     but we cache at the function level via 'use cache' + cacheLife(). */
  cacheComponents: true,

  /* The viz API's PNG renderer drives a headless Chromium (lib/viz/render.ts).
     Both packages ship native files and must stay out of the bundle: on
     Vercel, @sparticuz/chromium unpacks its brotli'd Chromium at run time. */
  serverExternalPackages: ["puppeteer-core", "@sparticuz/chromium"],

  /* ...and the Chromium it unpacks lives in brotli files under its bin/
     folder, which nothing imports, so file tracing leaves them out of the
     function and every render fails with "The input directory .../bin does
     not exist". Ship them with the two routes that render. */
  outputFileTracingIncludes: {
    "/api/v1/\\[viz\\]/\\[slug\\]": ["./node_modules/@sparticuz/chromium/bin/**/*"],
    "/api/mcp/\\[key\\]": ["./node_modules/@sparticuz/chromium/bin/**/*"],
  },

  /* Prerender resilience.

     Builds were failing wherever a prerendered page read Supabase. The cause
     was not SQL and not page count: the project was running on NANO compute,
     where 24 concurrent calls to a 2ms query each took 15 SECONDS, queued at
     the API layer. Next allows a cache entry 50 seconds to fill during
     prerender (hard-coded), so queued reads that would have succeeded blew
     past it and failed the build.

     Moving the instance to MICRO took that same 24-way test from 15.3s to
     1.27s, so no concurrency throttle is needed here any more. The retry stays
     as cheap insurance: a transient 500 costs one page retry instead of a
     ten-minute build.

     If builds ever start timing out again, check the instance size FIRST.
     staticGenerationMaxConcurrency (per worker) and
     staticGenerationMinPagesPerWorker (worker count) are the knobs to throttle
     with, but they treat the symptom. */
  experimental: {
    staticGenerationRetryCount: 2,
    /* Policy for `next upgrade --agent` and the upgrade reminders shown during
       dev/build: only nudge when the installed version has a security advisory. */
    agentUpgrade: "security",
  },

  /* Iframe-embedding policy. The portfolio sites (arnav.works and
     arnav2684.github.io) embed the Flickstat hub in an iframe; allow them to
     frame us, and block every OTHER origin — clickjacking protection for the
     sign-in / prediction pages, which Flickstat previously lacked entirely (no
     framing headers were sent).

     CSP `frame-ancestors` is the modern, cross-origin-capable mechanism.
     We deliberately do NOT send `X-Frame-Options`: its SAMEORIGIN can't allow a
     cross-origin parent, and `ALLOW-FROM` is unsupported in Chrome — either
     would silently block these origins in some browsers. frame-ancestors is
     honoured by all current browsers. */
  /* No route-level redirects.
     `/` renders the home page (the user's league hub), `/leagues` is the
     competition index, `/worldcup` is the World Cup hub. An earlier
     `/worldcup` -> `/` rule survived from when root WAS the World Cup and had
     to be deleted: left alone it pointed the World Cup at the leagues page,
     which no typecheck or build catches. */

  async headers() {
    const frameAncestors =
      "frame-ancestors 'self' https://arnav.works https://www.arnav.works https://arnav2684.github.io";
    return [
      {
        source: "/:path*",
        headers: [{ key: "Content-Security-Policy", value: frameAncestors }],
      },
      /* The embeddable cards are made to be framed by any site (blogs,
         Substack, Notion, MCP clients): see docs/VIZ_API_MCP_PLAN.md. Listed
         after the rule above so its value wins for these paths only; sign-in
         and every other page keep the restriction. The embeds hold no forms
         and no session actions, so there is nothing to clickjack. */
      {
        source: "/embed/:path*",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors *" }],
      },
    ];
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "oesmqklbdslpxfhsuwcv.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "www.thesportsdb.com",
      },
      {
        // YouTube thumbnails for trending_media cards (match highlights,
        // team Media tab, home trending rail).
        protocol: "https",
        hostname: "i.ytimg.com",
        pathname: "/vi/**",
      },
      {
        // Google account avatars (profiles.avatar_url from OAuth sign-in),
        // shown in the header account nav.
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        // FPL's own player cut-outs — the FALLBACK behind our hosted headshots
        // on the squad cards at /fantasy/team, for picks we have no `players`
        // row for. Scoped to the players path: this host also serves club
        // badges, kit renders and editorial imagery we have no reason to proxy.
        //
        // Missing photos there come back 403 rather than 404 — see
        // components/fantasy/fpl-player-photo.tsx.
        protocol: "https",
        hostname: "resources.premierleague.com",
        pathname: "/premierleague/photos/players/**",
      },
    ],
  },
};

export default nextConfig;
