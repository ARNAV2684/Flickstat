import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
    ],
  },
};

export default nextConfig;
