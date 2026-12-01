/**
 * Shared between the app and the service worker (no DOM or Node APIs here).
 */
export const SW_URL = "/serwist/sw.js";

/** Offline shells: the studio and the display, served from the cache when offline. */
export const STUDIO_SHELL = "/studio/offline";
export const DISPLAY_SHELL = "/display/offline";

/** Cache Storage names. The service worker serves from them; downloads fill them. */
export const SHELL_CACHE = "mezmur-offline-shell";
export const MEDIA_CACHE = "mezmur-offline-media";

/** Downloaded backgrounds and logos are served from this path (never by the server). */
export const OFFLINE_MEDIA_PREFIX = "/offline-media/";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const STUDIO_SERVICE = new RegExp(`^/studio/(${UUID})/?$`);
const DISPLAY_SESSION = /^\/display\/([A-Za-z0-9_-]{8,64})\/?$/;

/**
 * Where a page that can't reach the server goes instead: a service's studio to the offline
 * studio, a display window to the offline display, anything else to the list of downloads.
 */
export function offlineTarget(pathname: string): string {
  const service = STUDIO_SERVICE.exec(pathname)?.[1];
  if (service) return `${STUDIO_SHELL}?service=${service}`;
  const session = DISPLAY_SESSION.exec(pathname)?.[1];
  if (session && session !== "offline") return `${DISPLAY_SHELL}?session=${session}`;
  return STUDIO_SHELL;
}
