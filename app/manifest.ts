import type { MetadataRoute } from "next";

import { siteConfig } from "@/lib/config";

/** Installable app (Spec §9.8). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${siteConfig.name} — Worship Studio`,
    short_name: siteConfig.name,
    description: "Amharic worship lyrics, beautifully presented — even offline.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0b1020",
    theme_color: "#0b1020",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
