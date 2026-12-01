import { createSerwistRoute } from "@serwist/turbopack";

// Builds and serves the service worker (`/serwist/sw.js`) at build time. Precaches the build
// output (scripts, styles and fonts — woff2 is not in Serwist's default patterns) and /public.
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    swSrc: "sw/sw.ts",
    useNativeEsbuild: true,
    globPatterns: [
      ".next/static/**/*.{js,css,woff2,woff,svg,png,ico,webp,json}",
      "public/**/*.{png,svg,ico,webmanifest}",
    ],
    esbuildOptions: { format: "iife", sourcemap: false },
  },
);
