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
