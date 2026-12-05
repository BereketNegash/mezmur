import type { MetadataRoute } from "next";

import { routing } from "@/i18n/routing";
import { siteUrl } from "@/lib/seo";

/**
 * robots.txt: everything public may be crawled; account areas, the studio/projector windows
 * and technical routes are kept out of search results. Sign-in pages stay crawlable but say
 * `noindex` themselves.
 */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  const privatePerLocale = [
    "dashboard",
    "settings",
    "services",
    "verses",
    "church",
    "songs/new",
    "songs/import",
    "songs/*/edit",
    "invite/",
    "verify",
    "reset-password",
  ];
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/auth/",
          "/studio/",
          "/display/",
          "/serwist/",
          "/offline-media/",
          ...routing.locales.flatMap((l) => privatePerLocale.map((p) => `/${l}/${p}`)),
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
