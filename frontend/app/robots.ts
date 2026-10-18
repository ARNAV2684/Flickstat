import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // /stats-export is the scraper trap linked invisibly from the footer.
      // Disallowing it is what keeps Googlebot and the AI crawlers we allow
      // from ever touching it, so only scripts that ignore robots.txt get
      // caught. Do not remove it from this list.
      disallow: ["/api/", "/stats-export"],
    },
    sitemap: "https://www.flickstat.com/sitemap.xml",
  };
}
