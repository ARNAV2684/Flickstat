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

  /* Build-time throttle for prerendering.

     Our pages read Supabase at build, and a full prerender fans out far more
     parallel reads than the project's compute can answer: PostgREST starts
     returning 500s and queries get killed by the `anon` role's 3s statement
     timeout, which fails the whole build. The queries themselves are fast
     (the WC player-events read that broke the build is 63ms in isolation), so
     this is queueing, not slow SQL.

     Halving the concurrency keeps the fan-out inside what the database can
     serve, and one retry absorbs the occasional transient 500 rather than
     throwing away a ten-minute build. */
  experimental: {
    staticGenerationMaxConcurrency: 4,
    staticGenerationRetryCount: 2,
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
