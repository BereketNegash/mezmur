/**
 * Uploaded backgrounds are referenced as "upload:<uuid>" in themes; their file URL is a
 * short-lived signed URL added only while presenting, never saved.
 */
import type { BackgroundSettings, Theme } from "./schema";

export const DEFAULT_FALLBACK = "midnight-blue";

export interface ResolvableUpload {
  ref: string;
  kind: "image" | "video";
  url: string | null;
}

const bare = ({ src: _src, kind: _kind, ...rest }: BackgroundSettings): BackgroundSettings => rest;

/** Adds the current URL of an uploaded background, or falls back if it's gone. */
export function resolveTheme(theme: Theme, uploads: ResolvableUpload[]): Theme {
  const bg = theme.background;
  if (!bg.id.startsWith("upload:")) return { ...theme, background: bare(bg) };
  const upload = uploads.find((u) => u.ref === bg.id);
  if (!upload?.url)
    return { ...theme, background: { ...bare(bg), id: bg.fallback ?? DEFAULT_FALLBACK } };
  return { ...theme, background: { ...bare(bg), src: upload.url, kind: upload.kind } };
}

/** The theme as it is saved: no signed URLs. */
export function themeForStorage(theme: Theme): Theme {
  return { ...theme, background: bare(theme.background) };
}
