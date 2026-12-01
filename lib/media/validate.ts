/**
 * Upload checks shared by the server actions and tests (Spec §6): an allow-list of types,
 * the real type read from the file's first bytes ("magic bytes"), and size caps.
 */
export const MEDIA_TYPES = {
  "image/jpeg": { kind: "image", ext: "jpg" },
  "image/png": { kind: "image", ext: "png" },
  "image/webp": { kind: "image", ext: "webp" },
  "video/mp4": { kind: "video", ext: "mp4" },
  "video/webm": { kind: "video", ext: "webm" },
} as const;

export type MediaMime = keyof typeof MEDIA_TYPES;
export type MediaKind = "image" | "video";
export type UploadPurpose = "background" | "logo";

export const isMediaMime = (value: string): value is MediaMime => value in MEDIA_TYPES;

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/** The real type of a file from its first bytes (at least 16 are needed), or null. */
export function sniffMediaType(bytes: Uint8Array): MediaMime | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b))
    return "image/png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "image/webp";
  // ISO base media (MP4): "ftyp" box first. QuickTime (.mov, brand "qt  ") is left out:
  // browsers don't play it reliably.
  if (ascii(bytes, 4, 4) === "ftyp" && ascii(bytes, 8, 4) !== "qt  ") return "video/mp4";
  // WebM: an EBML header whose doc type is "webm" (plain Matroska is left out).
  if (
    [0x1a, 0x45, 0xdf, 0xa3].every((b, i) => bytes[i] === b) &&
    ascii(bytes, 0, 64).includes("webm")
  )
    return "video/webm";
  return null;
}

export interface MediaLimits {
  imageBytes: number;
  videoBytes: number;
  videoBackgrounds: boolean;
}

export type UploadProblem = "type" | "tooBig" | "videoNotIncluded";

/** Checks a declared or detected upload against the purpose and the plan's limits. */
export function checkUpload(
  mime: string,
  size: number,
  purpose: UploadPurpose,
  limits: MediaLimits,
): UploadProblem | null {
  if (!isMediaMime(mime)) return "type";
  const kind = MEDIA_TYPES[mime].kind;
  if (purpose === "logo" && kind !== "image") return "type";
  if (kind === "video" && !limits.videoBackgrounds) return "videoNotIncluded";
  if (!(size > 0) || size > (kind === "video" ? limits.videoBytes : limits.imageBytes))
    return "tooBig";
  return null;
}
