"use client";

import { getOfflineServiceAction } from "./actions";
import { DISPLAY_SHELL, MEDIA_CACHE, SHELL_CACHE, STUDIO_SHELL } from "./constants";
import {
  assetKind,
  extractAssetUrls,
  extractCssUrls,
  neededUploads,
  offlineMedia,
  offlineMediaUrl,
  storageFileName,
  type OfflineAsset,
  type OfflinePackage,
} from "./package";
import { deletePackage, getPackage, listPackages, putPackage } from "./store";

export type DownloadProblem = "unsupported" | "notFound" | "failed";

export interface AssetResult {
  asset: OfflineAsset;
  ok: boolean;
}

export interface DownloadResult {
  ok: boolean;
  problem?: DownloadProblem;
  pkg?: OfflinePackage;
  /** Per-asset results of the verification step. */
  results: AssetResult[];
}

const cacheFor = (asset: Pick<OfflineAsset, "cache">) =>
  asset.cache === "media" ? MEDIA_CACHE : SHELL_CACHE;

/** Resolves once the service worker controls this page (needed to work offline). */
async function serviceWorkerReady(timeoutMs = 20_000): Promise<boolean> {
  if (!("serviceWorker" in navigator)) return false;
  const ready = navigator.serviceWorker.ready.then(() => true);
  const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs));
  if (!(await Promise.race([ready, timeout]))) return false;
  if (navigator.serviceWorker.controller) return true;
  // First visit: the new worker claims open pages as soon as it activates.
  return new Promise((resolve) => {
    const done = () => resolve(Boolean(navigator.serviceWorker.controller));
    navigator.serviceWorker.addEventListener("controllerchange", done, { once: true });
    setTimeout(done, timeoutMs);
  });
}

async function store(cache: Cache, url: string, source = url): Promise<Response | null> {
  try {
    const res = await fetch(source, { credentials: "same-origin", cache: "no-store" });
    if (!res.ok || res.redirected) return null;
    await cache.put(url, res.clone());
    return res;
  } catch {
    return null;
  }
}

/**
 * Downloads everything needed to present a service offline (Spec §9.8): the service, every
 * song, the church's themes, the backgrounds they use, the logo, fonts and the studio and
 * display pages. Then verifies it all by reading it back; only a verified package is ready.
 */
export async function downloadService(
  serviceId: string,
  onProgress: (done: number, total: number) => void = () => undefined,
): Promise<DownloadResult> {
  if (!(await serviceWorkerReady())) return { ok: false, problem: "unsupported", results: [] };
  await navigator.storage?.persist?.().catch(() => false);

  const data = await getOfflineServiceAction(serviceId).catch(() => null);
  if (!data) return { ok: false, problem: "notFound", results: [] };

  const shell = await caches.open(SHELL_CACHE);
  const mediaCache = await caches.open(MEDIA_CACHE);
  const assets: OfflineAsset[] = [];
  const pages = [STUDIO_SHELL, DISPLAY_SHELL];
  let currentBackground: string | null = null;
  try {
    const saved = JSON.parse(
      localStorage.getItem(`mezmur.studio.theme.${data.workspace.id}`) ?? "null",
    ) as { background?: { id?: string } } | null;
    currentBackground = saved?.background?.id ?? null;
  } catch {
    // No saved look in this browser.
  }
  const uploads = neededUploads(data.media, data.service.entries, currentBackground);
  const logoName = data.media.logoUrl ? `logo-${storageFileName(data.media.logoUrl)}` : null;
  const total = () => pages.length + assets.length + uploads.length + (logoName ? 1 : 0);
  let done = 0;
  const tick = () => onProgress(++done, Math.max(total(), done));

  // 1. The studio and display pages, and every build file they use (fonts via the CSS).
  const seen = new Set<string>();
  const queue: string[] = [];
  for (const page of pages) {
    const res = await store(shell, page);
    assets.push({ url: page, cache: "shell", kind: "page" });
    if (res) for (const url of extractAssetUrls(await res.text())) queue.push(url);
    tick();
  }
  while (queue.length) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    const asset: OfflineAsset = { url, cache: "shell", kind: assetKind(url) };
    assets.push(asset);
    const res = await store(shell, url);
    if (res && asset.kind === "style")
      for (const nested of extractCssUrls(await res.text(), url)) queue.push(nested);
    tick();
  }

  // 2. Backgrounds the service may show, and the church logo.
  for (const upload of uploads) {
    const url = offlineMediaUrl(`${upload.id}-${storageFileName(upload.url!)}`);
    assets.push({
      url,
      cache: "media",
      kind: upload.kind,
      bytes: upload.fileSize,
      source: upload.url!,
    });
    await store(mediaCache, url, upload.url!);
    tick();
  }
  let logoUrl: string | null = null;
  if (logoName && data.media.logoUrl) {
    logoUrl = offlineMediaUrl(logoName);
    assets.push({ url: logoUrl, cache: "media", kind: "image", source: data.media.logoUrl });
    await store(mediaCache, logoUrl, data.media.logoUrl);
    tick();
  }

  // 3. The service itself.
  const pkg: OfflinePackage = {
    format: 1,
    serviceId,
    serviceUpdatedAt: data.service.updatedAt,
    title: data.service.title,
    date: data.date,
    workspace: { ...data.workspace, canEdit: false },
    service: data.service,
    songs: data.songs,
    media: offlineMedia(data.media, uploads, logoUrl),
    assets: assets.map(({ source: _source, ...a }) => a),
    downloadedAt: new Date().toISOString(),
    verifiedAt: null,
  };
  await putPackage(pkg);

  // 4. Verify by reading everything back.
  return verifyPackage(serviceId);
}

/** Reads back the package and every asset; marks it verified only if all of it is there. */
export async function verifyPackage(serviceId: string): Promise<DownloadResult> {
  const pkg = await getPackage(serviceId);
  if (!pkg) return { ok: false, problem: "failed", results: [] };
  const results: AssetResult[] = [];
  for (const asset of pkg.assets) {
    let ok = false;
    try {
      const res = await (await caches.open(cacheFor(asset))).match(asset.url);
      if (res?.ok) {
        const size = (await res.blob()).size;
        ok = size > 0 && (asset.bytes === undefined || size === asset.bytes);
      }
    } catch {
      ok = false;
    }
    results.push({ asset, ok });
  }
  const songIds = new Set(pkg.songs.map((s) => s.id));
  const songsOk = pkg.service.entries.every((e) => e.kind !== "song" || songIds.has(e.songId));
  const controlled = Boolean(navigator.serviceWorker?.controller);
  const ok = songsOk && controlled && results.every((r) => r.ok);
  const verified: OfflinePackage = { ...pkg, verifiedAt: ok ? new Date().toISOString() : null };
  await putPackage(verified);
  return { ok, problem: ok ? undefined : "failed", pkg: verified, results };
}

/** Removes a download and any offline files no other download uses. */
export async function removeDownload(serviceId: string): Promise<void> {
  const pkg = await getPackage(serviceId);
  await deletePackage(serviceId);
  if (!pkg) return;
  const others = new Set((await listPackages()).flatMap((p) => p.assets.map((a) => a.url)));
  const media = await caches.open(MEDIA_CACHE);
  for (const asset of pkg.assets)
    if (asset.cache === "media" && !others.has(asset.url)) await media.delete(asset.url);
}
