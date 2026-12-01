import { stageSize } from "./aspect";
import type { Theme, Typography } from "./schema";

const baseTypography: Typography = {
  fontFamily: "sans",
  fontSize: "auto",
  fontWeight: 600,
  color: "#ffffff",
  align: "center",
  lineHeight: 1.6,
  letterSpacing: 0,
  verticalPosition: "middle",
  maxWidth: 92,
  shadow: true,
  boxColor: null,
  boxOpacity: 0,
  secondary: "none",
};

const baseTheme: Theme = {
  typography: baseTypography,
  background: { id: "midnight-blue", brightness: 1, overlay: 0.15, blur: 0, speed: 1 },
  transition: "crossfade",
  aspect: { w: 16, h: 9 },
  safeArea: 6,
  footer: { enabled: false, align: "center" },
};

/** Footer text size (reference px) and the space it reserves at the bottom. */
export function footerMetrics(t: Theme): { fontSize: number; reserve: number } {
  const { width, height } = stageSize(t.aspect);
  const fontSize = Math.max(18, Math.round(Math.min(width, height) * 0.03));
  return { fontSize, reserve: Math.round(fontSize * 2) };
}

function theme(
  patch: { typography?: Partial<Typography>; background?: Partial<Theme["background"]> } & Partial<
    Omit<Theme, "typography" | "background">
  >,
): Theme {
  return {
    ...baseTheme,
    ...patch,
    typography: { ...baseTypography, ...patch.typography },
    background: { ...baseTheme.background, ...patch.background },
  };
}

/** Built-in themes (Spec §9.7). Organization themes arrive in M3. */
export const BUILT_IN_THEMES: { id: string; nameAm: string; nameEn: string; theme: Theme }[] = [
  { id: "classic", nameAm: "ክላሲክ", nameEn: "Classic", theme: theme({}) },
  {
    id: "heavenly",
    nameAm: "ሰማያዊ ብርሃን",
    nameEn: "Heavenly",
    theme: theme({ background: { id: "heavenly-dawn", overlay: 0.3 } }),
  },
  {
    id: "golden",
    nameAm: "ወርቃማ",
    nameEn: "Golden",
    theme: theme({
      typography: { fontFamily: "serif", color: "#fff6e0", fontWeight: 600 },
      background: { id: "golden-hour", overlay: 0.35 },
    }),
  },
  {
    id: "praise",
    nameAm: "ውዳሴ",
    nameEn: "Praise",
    theme: theme({
      background: { id: "violet-aurora", overlay: 0.25 },
      typography: { fontWeight: 700 },
    }),
  },
  {
    id: "minimal",
    nameAm: "ቀላል",
    nameEn: "Minimal",
    theme: theme({
      background: { id: "black", overlay: 0 },
      typography: { shadow: false },
      transition: "fade",
    }),
  },
  {
    id: "lower-third",
    nameAm: "የታችኛው ሶስተኛ",
    nameEn: "Lower third (streaming)",
    theme: theme({
      typography: {
        verticalPosition: "bottom",
        maxWidth: 90,
        boxColor: "#000000",
        boxOpacity: 0.6,
        shadow: false,
        lineHeight: 1.5,
      },
      background: { id: "charcoal", overlay: 0 },
      transition: "minimal",
    }),
  },
  {
    id: "daylight",
    nameAm: "የቀን ብርሃን",
    nameEn: "Daylight",
    theme: theme({
      typography: { color: "#10131c", shadow: false },
      background: { id: "soft-clouds", overlay: 0 },
    }),
  },
];

export const DEFAULT_THEME: Theme = BUILT_IN_THEMES[0]!.theme;

/** Font size limits (reference px) for auto-fit on a stage of this theme's shape. */
export function fontSizeRange(t: Theme): { min: number; max: number } {
  const { width, height } = stageSize(t.aspect);
  const short = Math.min(width, height);
  return { min: Math.max(16, Math.round(short * 0.025)), max: Math.round(short * 0.14) };
}
