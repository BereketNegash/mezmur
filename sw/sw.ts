/**
 * Service worker (Spec §9.8). Built by Serwist (app/serwist/[path]/route.ts):
 *  - precaches every build file (scripts, styles, fonts) and /public;
 *  - serves downloaded backgrounds and logos from the media cache (with Range for video);
 *  - serves the offline studio/display shells from the cache first, so presenting never
 *    waits on the network;
 *  - sends pages that can't reach the server to their offline versions.
 */
import {
  CacheFirst,
  RangeRequestsPlugin,
  Serwist,
  type PrecacheEntry,
  type SerwistGlobalConfig,
} from "serwist";

import {
  DISPLAY_SHELL,
  MEDIA_CACHE,
  OFFLINE_MEDIA_PREFIX,
  offlineTarget,
  SHELL_CACHE,
  STUDIO_SHELL,
} from "../lib/offline/constants";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

async function cachedShell(pathname: string): Promise<Response | undefined> {
  return (await caches.open(SHELL_CACHE)).match(pathname);
}

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith(OFFLINE_MEDIA_PREFIX),
      handler: new CacheFirst({ cacheName: MEDIA_CACHE, plugins: [new RangeRequestsPlugin()] }),
    },
    {
      // Build files an offline shell still needs after an app update (no longer precached).
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/_next/static/"),
      handler: new CacheFirst({ cacheName: SHELL_CACHE }),
    },
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin &&
        request.mode === "navigate" &&
        (url.pathname === STUDIO_SHELL || url.pathname === DISPLAY_SHELL),
      handler: async ({ request, url }) => (await cachedShell(url.pathname)) ?? fetch(request),
    },
    {
      matcher: ({ request, sameOrigin }) => sameOrigin && request.mode === "navigate",
      handler: async ({ request, url }) => {
        try {
          return await fetch(request);
        } catch {
          const target = offlineTarget(url.pathname);
          if (await cachedShell(target.split("?")[0]!)) return Response.redirect(target, 302);
          return Response.error();
        }
      },
    },
  ],
});

serwist.addEventListeners();
