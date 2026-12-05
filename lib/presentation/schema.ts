/**
 * Presentation data types and the presenter ↔ display sync protocol (Spec §9.6, §9.7).
 * Every message is versioned and validated with Zod on arrival; anything that doesn't
 * parse is ignored, so a stale or foreign message can never break the display.
 */
import { z } from "zod";

export const PROTOCOL_VERSION = 1 as const;

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/**
 * Where a background or logo file comes from: a signed storage URL, or (offline) a copy
 * saved on this computer and served by the service worker. Nothing else is accepted.
 */
const mediaUrl = z.union([
  z.url({ protocol: /^https?$/ }).max(4096),
  z.string().regex(/^\/offline-media\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,199}$/),
]);

export const aspectSchema = z.object({
  w: z.number().min(1).max(100),
  h: z.number().min(1).max(100),
});
export type Aspect = z.infer<typeof aspectSchema>;

export const typographySchema = z.object({
  fontFamily: z.enum(["sans", "serif"]),
  /** "auto" = largest size that fits; otherwise px on the 1920-wide reference stage. */
  fontSize: z.union([z.literal("auto"), z.number().int().min(24).max(240)]),
  fontWeight: z.number().int().min(300).max(900),
  color: hexColor,
  align: z.enum(["left", "center", "right"]),
  lineHeight: z.number().min(1.2).max(2.4),
  letterSpacing: z.number().min(-0.05).max(0.3),
  verticalPosition: z.enum(["top", "middle", "bottom"]),
  /** Text block width as % of the safe area. */
  maxWidth: z.number().min(40).max(100),
  shadow: z.boolean(),
  boxColor: hexColor.nullable(),
  boxOpacity: z.number().min(0).max(1),
  /** Optional smaller second-language line (the song's English title). */
  secondary: z.enum(["none", "title"]),
});
export type Typography = z.infer<typeof typographySchema>;

export const backgroundSettingsSchema = z.object({
  /** A built-in background id, or "upload:<uuid>" for a church's uploaded image/video. */
  id: z.string().min(1).max(64),
  brightness: z.number().min(0.3).max(1.5),
  overlay: z.number().min(0).max(0.9),
  blur: z.number().min(0).max(20),
  speed: z.number().min(0).max(3),
  /** Uploads only: a short-lived signed URL (never stored in saved themes). */
  src: mediaUrl.optional(),
  kind: z.enum(["image", "video"]).optional(),
  /** Built-in background shown if the upload can't be loaded (Spec §9.7). */
  fallback: z.string().min(1).max(64).optional(),
});
export type BackgroundSettings = z.infer<typeof backgroundSettingsSchema>;

export const TRANSITIONS = ["none", "fade", "crossfade", "slide", "minimal"] as const;

export const themeSchema = z.object({
  typography: typographySchema,
  background: backgroundSettingsSchema,
  transition: z.enum(TRANSITIONS),
  aspect: aspectSchema,
  /** Padding around the text as % of the stage's shorter side. */
  safeArea: z.number().min(0).max(15),
  /** Church name in small text along the bottom of every slide. */
  footer: z
    .object({ enabled: z.boolean(), align: z.enum(["left", "center", "right"]) })
    .default({ enabled: false, align: "center" }),
});
export type Theme = z.infer<typeof themeSchema>;

/**
 * A sermon-verse slide: the reference and the verses with their numbers, drawn left-aligned
 * with small verse numbers (Sermon verses). `lines` still carries the same text, so a display
 * window from before this field existed shows the verses as plain lines.
 */
export const slideVersesSchema = z.object({
  reference: z.string().max(400),
  items: z
    .array(
      z.object({
        number: z.number().int().min(1).max(999).nullable(),
        text: z.string().max(4000),
      }),
    )
    .min(1)
    .max(40),
});
export type SlideVerses = z.infer<typeof slideVersesSchema>;

export const slideContentSchema = z.object({
  /** Changes whenever the visible text changes (drives transitions). */
  key: z.string().max(300),
  lines: z.array(z.string().max(2000)).max(40),
  secondary: z.string().max(300).nullable(),
  lang: z.enum(["am", "en"]),
  verses: slideVersesSchema.optional(),
});
export type SlideContent = z.infer<typeof slideContentSchema>;

export const displayStateSchema = z.object({
  slide: slideContentSchema.nullable(),
  black: z.boolean(),
  clear: z.boolean(),
  logo: z.boolean(),
  logoText: z.string().max(120),
  /** The church's logo (signed URL) for the logo screen; the cross is shown without one. */
  logoUrl: mediaUrl.nullable().default(null),
  theme: themeSchema,
});
export type DisplayState = z.infer<typeof displayStateSchema>;

const base = {
  v: z.literal(PROTOCOL_VERSION),
  session: z.string().min(1).max(64),
  /** Sender instance id (a presenter tab or a display window). */
  sender: z.string().min(1).max(64),
  /** Presenter instance start time; a newer epoch always wins. */
  epoch: z.number().int().nonnegative(),
  /** Monotonic within an epoch. */
  seq: z.number().int().nonnegative(),
};

export const messageSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("STATE_SNAPSHOT"), state: displayStateSchema }),
  z.object({ ...base, type: z.literal("SLIDE_CHANGE"), slide: slideContentSchema.nullable() }),
  z.object({ ...base, type: z.literal("THEME_CHANGE"), theme: themeSchema }),
  z.object({ ...base, type: z.literal("BACKGROUND_CHANGE"), background: backgroundSettingsSchema }),
  z.object({ ...base, type: z.literal("BLACK"), on: z.boolean() }),
  z.object({ ...base, type: z.literal("CLEAR"), on: z.boolean() }),
  z.object({ ...base, type: z.literal("LOGO"), on: z.boolean() }),
  z.object({ ...base, type: z.literal("PING") }),
  z.object({ ...base, type: z.literal("PONG"), replyTo: z.string().max(64) }),
  z.object({ ...base, type: z.literal("REQUEST_SNAPSHOT") }),
]);
export type PresentationMessage = z.infer<typeof messageSchema>;
export type MessageType = PresentationMessage["type"];

/** Messages that change what the audience sees (sent by the presenter). */
export const STATE_MESSAGES: ReadonlySet<MessageType> = new Set([
  "STATE_SNAPSHOT",
  "SLIDE_CHANGE",
  "THEME_CHANGE",
  "BACKGROUND_CHANGE",
  "BLACK",
  "CLEAR",
  "LOGO",
]);

/** Parses untrusted input into a message, or null. Accepts objects or JSON strings. */
export function parseMessage(data: unknown): PresentationMessage | null {
  let value = data;
  if (typeof data === "string") {
    try {
      value = JSON.parse(data);
    } catch {
      return null;
    }
  }
  const result = messageSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** A message without its envelope fields (distributes over the union). */
export type MessageBody = PresentationMessage extends infer M
  ? M extends PresentationMessage
    ? Omit<M, "v" | "session" | "sender" | "epoch" | "seq">
    : never
  : never;
