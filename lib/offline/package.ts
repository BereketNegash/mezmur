/**
 * Offline service packages (Spec §9.8): types and pure helpers shared by the download code,
 * the offline studio and tests.
 */
import type { StudioMedia, UploadedBackground } from "@/lib/media/queries";
import type { PresentationSong } from "@/lib/studio/actions";
import type { SetEntry } from "@/lib/studio/set-entries";

import { OFFLINE_MEDIA_PREFIX } from "./constants";

export interface OfflineAsset {
  url: string;
  cache: "shell" | "media";
  kind: "page" | "script" | "style" | "font" | "image" | "video" | "other";
  /** Expected size, when known (media), for verification. */
  bytes?: number;
  /** Where it came from (signed URL for media); not stored in the package. */
  source?: string;
}

export interface OfflinePackage {
  format: 1;
  serviceId: string;
  /** The service's `updated_at` when downloaded (an "update available" check). */
  serviceUpdatedAt: string;
  title: string;
  date: string | null;
  workspace: { id: string; name: string; logoText: string; canEdit: false };
  service: { id: string; title: string; updatedAt: string; entries: SetEntry[] };
  songs: PresentationSong[];
  /** Media with URLs pointing at the offline copies. */
  media: StudioMedia;
  assets: OfflineAsset[];
  downloadedAt: string;
  /** Set only after every asset was read back successfully. */
  verifiedAt: string | null;
}

/** Build files referenced by a page (script/link tags and the inline RSC payload). */
export function extractAssetUrls(html: string): string[] {
  const found = new Set<string>();
  for (const m of html.replace(/\\\//g, "/").matchAll(/\/_next\/static\/[A-Za-z0-9_\-./~%@]+/g)) {
    const url = m[0].replace(/[\\.]+$/, "");
    if (!url.endsWith(".map")) found.add(url);
  }
  return [...found];
}

/** Fonts and images a stylesheet loads (absolute paths on this site). */
export function extractCssUrls(css: string, stylesheetUrl: string): string[] {
  const found = new Set<string>();
  for (const m of css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) {
    const raw = m[2]!.trim();
    if (raw.startsWith("data:")) continue;
    const url = new URL(raw, `https://local${stylesheetUrl}`);
    if (url.origin === "https://local") found.add(url.pathname);
  }
  return [...found];
}

export function assetKind(url: string): OfflineAsset["kind"] {
  if (/\.js(\?|$)/.test(url)) return "script";
  if (/\.css(\?|$)/.test(url)) return "style";
  if (/\.(woff2?|ttf|otf)(\?|$)/.test(url)) return "font";
  if (/\.(png|jpe?g|webp|svg|ico)(\?|$)/.test(url)) return "image";
  return "other";
}

/** Uploaded backgrounds a service may show offline: used by its themes and favourites. */
export function neededUploads(
  media: Pick<StudioMedia, "uploads" | "themes" | "favorites" | "defaultThemeId">,
  entries: SetEntry[],
  currentBackgroundId: string | null,
): UploadedBackground[] {
  const refs = new Set<string>(media.favorites);
  for (const theme of media.themes) refs.add(theme.theme.background.id);
  if (currentBackgroundId) refs.add(currentBackgroundId);
  // Item themes and the church default are among `themes`; listed for clarity.
  void entries;
  return media.uploads.filter((u) => refs.has(u.ref) && u.url);
}

export const offlineMediaUrl = (name: string) => `${OFFLINE_MEDIA_PREFIX}${name}`;

/** The last path segment of a storage URL (its unique file name), without the query. */
export function storageFileName(url: string): string {
  return decodeURIComponent(new URL(url, "https://local").pathname.split("/").pop() ?? "");
}

/** Media as the offline studio sees it: only the downloaded files, at their offline URLs. */
export function offlineMedia(
  media: StudioMedia,
  downloaded: UploadedBackground[],
  logo: string | null,
): StudioMedia {
  const keep = new Set(downloaded.map((u) => u.id));
  return {
    ...media,
    uploads: media.uploads
      .filter((u) => keep.has(u.id))
      .map((u) => ({ ...u, url: offlineMediaUrl(`${u.id}-${storageFileName(u.url!)}`) })),
    logoUrl: logo,
  };
}

/** A package needs downloading again when the service changed since. */
export function isStale(pkg: Pick<OfflinePackage, "serviceUpdatedAt">, updatedAt: string): boolean {
  return new Date(updatedAt).getTime() > new Date(pkg.serviceUpdatedAt).getTime();
}
