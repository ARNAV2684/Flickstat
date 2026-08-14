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
  /* `/` is the World Cup hub again (PL home content moved back out to
     `/leagues/premier-league`). Permanently redirect the old `/worldcup` hub
     URL to root so shared/indexed links keep working — WC sub-pages
     (`/worldcup/group/*`, `/worldcup/bracket`, etc.) are unaffected, this only
     matches the exact `/worldcup` path. */
  async redirects() {
    return [
      {
        source: "/worldcup",
        destination: "/",
        permanent: true,
      },
    ];
  },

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
    ],
  },
};

export default nextConfig;
