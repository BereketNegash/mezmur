/**
 * The looks a slide preview outside the studio can use: the look the studio on this computer
 * last used, the church's saved themes, and the built-in themes.
 */
import { aspectId, presetFor } from "./aspect";
import { themeSchema, type Aspect, type Theme } from "./schema";
import { BUILT_IN_THEMES } from "./themes";

/** Where the studio keeps this browser's current look for a workspace. */
export const studioThemeKey = (organizationId: string) => `mezmur.studio.theme.${organizationId}`;

export interface LookOption {
  /** "studio", "church:<theme id>" or "builtin:<id>". */
  id: string;
  kind: "studio" | "church" | "builtin";
  /** Church theme name; built-ins carry both languages. */
  name: string;
  nameEn: string;
  theme: Theme;
  churchDefault: boolean;
}

export function lookOptions({
  studio,
  themes,
  defaultThemeId,
}: {
  /** The studio's stored look (unvalidated: straight from storage). */
  studio: unknown;
  themes: { id: string; name: string; theme: Theme }[];
  defaultThemeId: string | null;
}): LookOption[] {
  const parsed = themeSchema.safeParse(studio);
  return [
    ...(parsed.success
      ? [
          {
            id: "studio",
            kind: "studio" as const,
            name: "",
            nameEn: "",
            theme: parsed.data,
            churchDefault: false,
          },
        ]
      : []),
    ...themes.map((s) => ({
      id: `church:${s.id}`,
      kind: "church" as const,
      name: s.name,
      nameEn: s.name,
      theme: s.theme,
      churchDefault: s.id === defaultThemeId,
    })),
    ...BUILT_IN_THEMES.map((b) => ({
      id: `builtin:${b.id}`,
      kind: "builtin" as const,
      name: b.nameAm,
      nameEn: b.nameEn,
      theme: b.theme,
      churchDefault: false,
    })),
  ];
}

/**
 * The look to start with: the one chosen here before (if it still exists), else what the
 * studio shows now, else the church default, else the first built-in theme.
 */
export function initialLookId(options: LookOption[], remembered: unknown): string {
  if (typeof remembered === "string" && options.some((o) => o.id === remembered)) return remembered;
  return (
    options.find((o) => o.kind === "studio")?.id ??
    options.find((o) => o.churchDefault)?.id ??
    options.find((o) => o.kind === "builtin")!.id
  );
}

/**
 * The previewed look on a screen of this shape. The studio's own margins win over a saved
 * theme's (as when the studio presents a theme chosen in the planner).
 */
export function previewTheme(option: LookOption, aspect: Aspect, studio: Theme | null): Theme {
  return { ...option.theme, aspect, safeArea: studio?.safeArea ?? option.theme.safeArea };
}

/** The screen shapes to offer: the common ones, plus the studio's if it is another shape. */
export function previewAspects(common: Aspect[], studio: Theme | null): Aspect[] {
  if (!studio) return common;
  const id = aspectId(studio.aspect);
  if (common.some((a) => aspectId(a) === id)) return common;
  return [...common, presetFor(studio.aspect)?.aspect ?? studio.aspect];
}
