"use client";

import { PlayIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ASPECT_PRESETS, aspectId, parseAspect, presetFor } from "@/lib/presentation/aspect";
import { BACKGROUND_CATEGORIES, BACKGROUNDS } from "@/lib/presentation/backgrounds";
import { TRANSITIONS, type Theme, type Typography } from "@/lib/presentation/schema";
import { BUILT_IN_THEMES } from "@/lib/presentation/themes";
import type { StudioMedia, UploadedBackground } from "@/lib/media/queries";
import { cn } from "@/lib/utils";

import { ChurchBackgrounds, ChurchThemes, type MediaPermissions } from "./church-media";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-b border-border px-3 py-4">
      <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Slider({
  id,
  label,
  value,
  min,
  max,
  step,
  onChange,
  format = (v) => String(v),
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
}) {
  return (
    <div className="grid gap-1">
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="text-xs font-normal text-text-secondary">
          {label}
        </Label>
        <span className="text-xs text-text-muted tabular-nums">{format(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--accent)]"
      />
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid gap-1">
      <span className="text-xs text-text-secondary">{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        className="grid auto-cols-fr grid-flow-col gap-1 rounded-md bg-surface p-1"
      >
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-sm px-2 py-1 text-xs text-text-secondary hover:text-text-primary focus-visible:outline-2 focus-visible:outline-ring",
              value === o.value && "bg-surface-elevated text-text-primary shadow-sm",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center justify-between gap-3 text-xs text-text-secondary"
    >
      {label}
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-[var(--accent)]"
      />
    </label>
  );
}

export function AppearancePanel({
  theme,
  linesPerSlide,
  churchName,
  organizationId,
  media,
  setMedia,
  permissions,
  churchMedia = true,
  onTheme,
  onLinesPerSlide,
}: {
  theme: Theme;
  linesPerSlide: number;
  /** Empty in a personal workspace (no church name to show). */
  churchName: string;
  organizationId: string;
  media: StudioMedia;
  setMedia: (update: (m: StudioMedia) => StudioMedia) => void;
  permissions: MediaPermissions;
  /** Saved church themes and uploaded backgrounds (hidden for guests). */
  churchMedia?: boolean;
  onTheme: (theme: Theme) => void;
  onLinesPerSlide: (lines: number) => void;
}) {
  const t = useTranslations("studio.appearance");
  const locale = useLocale();
  const ty = theme.typography;
  const bg = theme.background;
  const preset = presetFor(theme.aspect);
  const [custom, setCustom] = useState(preset ? "" : aspectId(theme.aspect));
  const [customInvalid, setCustomInvalid] = useState(false);

  const typography = (patch: Partial<Typography>) =>
    onTheme({ ...theme, typography: { ...ty, ...patch } });
  const background = (patch: Partial<Theme["background"]>) =>
    onTheme({ ...theme, background: { ...bg, ...patch } });
  // Built-in: drop any upload's URL. Upload: remember the built-in to fall back to.
  const chooseBackground = (choice: { id: string } | UploadedBackground) => {
    const { src: _src, kind: _kind, fallback, ...rest } = bg;
    if ("ref" in choice)
      onTheme({
        ...theme,
        background: {
          ...rest,
          id: choice.ref,
          src: choice.url ?? undefined,
          kind: choice.kind,
          fallback: bg.id.startsWith("upload:") ? fallback : bg.id,
        },
      });
    else onTheme({ ...theme, background: { ...rest, id: choice.id } });
  };
  const name = (item: { nameAm: string; nameEn: string }) =>
    locale === "am" ? item.nameAm : item.nameEn;
  const matchingTheme = BUILT_IN_THEMES.find(
    (b) =>
      JSON.stringify(b.theme) ===
      JSON.stringify({
        ...theme,
        aspect: b.theme.aspect,
        safeArea: b.theme.safeArea,
        footer: b.theme.footer,
      }),
  );

  return (
    <div className="min-h-0 overflow-y-auto" data-testid="appearance-panel">
      {churchMedia ? (
        <Section title={t("churchThemes")}>
          <ChurchThemes
            organizationId={organizationId}
            theme={theme}
            media={media}
            setMedia={setMedia}
            permissions={permissions}
            onApply={onTheme}
          />
        </Section>
      ) : null}

      <Section title={t("theme")}>
        <div className="grid grid-cols-2 gap-1.5">
          {BUILT_IN_THEMES.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() =>
                onTheme({
                  ...b.theme,
                  aspect: theme.aspect,
                  safeArea: theme.safeArea,
                  footer: theme.footer,
                })
              }
              aria-pressed={matchingTheme?.id === b.id}
              className={cn(
                "rounded-md border border-border px-2 py-1.5 text-left text-xs hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring",
                matchingTheme?.id === b.id && "border-accent bg-accent-soft",
              )}
            >
              {name(b)}
            </button>
          ))}
        </div>
      </Section>

      <Section title={t("background")}>
        {churchMedia ? (
          <ChurchBackgrounds
            organizationId={organizationId}
            theme={theme}
            media={media}
            setMedia={setMedia}
            permissions={permissions}
            onSelect={chooseBackground}
          />
        ) : null}
        {BACKGROUND_CATEGORIES.map((category) => (
          <div key={category} className="grid gap-1">
            <span className="text-[11px] text-text-muted">{t(`categories.${category}`)}</span>
            <div className="grid grid-cols-4 gap-1.5">
              {BACKGROUNDS.filter((b) => b.category === category).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  title={name(b)}
                  aria-label={name(b)}
                  aria-pressed={bg.id === b.id}
                  onClick={() => chooseBackground({ id: b.id })}
                  data-testid={`bg-${b.id}`}
                  className={cn(
                    "flex aspect-video items-center justify-center rounded-sm border border-border focus-visible:outline-2 focus-visible:outline-ring",
                    bg.id === b.id && "ring-2 ring-accent ring-offset-1 ring-offset-surface-sunken",
                  )}
                  style={{ background: b.css, backgroundSize: b.pan ? "400% 400%" : undefined }}
                >
                  {b.motion ? (
                    <PlayIcon
                      aria-hidden
                      className="m-auto size-3.5 fill-white/80 text-white/80 drop-shadow"
                    />
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        ))}
        <Slider
          id="bg-brightness"
          label={t("brightness")}
          value={bg.brightness}
          min={0.3}
          max={1.5}
          step={0.05}
          onChange={(v) => background({ brightness: v })}
          format={(v) => `${Math.round(v * 100)}%`}
        />
        <Slider
          id="bg-overlay"
          label={t("overlay")}
          value={bg.overlay}
          min={0}
          max={0.9}
          step={0.05}
          onChange={(v) => background({ overlay: v })}
          format={(v) => `${Math.round(v * 100)}%`}
        />
        <Slider
          id="bg-blur"
          label={t("blur")}
          value={bg.blur}
          min={0}
          max={20}
          step={1}
          onChange={(v) => background({ blur: v })}
        />
        <Slider
          id="bg-speed"
          label={t("speed")}
          value={bg.speed}
          min={0}
          max={3}
          step={0.25}
          onChange={(v) => background({ speed: v })}
          format={(v) => `${v}×`}
        />
      </Section>

      <Section title={t("text")}>
        <Segmented
          label={t("font")}
          value={ty.fontFamily}
          onChange={(v) => typography({ fontFamily: v })}
          options={[
            { value: "sans", label: t("fontSans") },
            { value: "serif", label: t("fontSerif") },
          ]}
        />
        <Toggle
          id="ty-auto"
          label={t("auto")}
          checked={ty.fontSize === "auto"}
          onChange={(auto) => typography({ fontSize: auto ? "auto" : 96 })}
        />
        {ty.fontSize !== "auto" ? (
          <Slider
            id="ty-size"
            label={t("size")}
            value={ty.fontSize}
            min={24}
            max={240}
            step={2}
            onChange={(v) => typography({ fontSize: v })}
            format={(v) => `${v}px`}
          />
        ) : null}
        <Slider
          id="ty-weight"
          label={t("weight")}
          value={ty.fontWeight}
          min={300}
          max={900}
          step={100}
          onChange={(v) => typography({ fontWeight: v })}
        />
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="ty-color" className="text-xs font-normal text-text-secondary">
            {t("color")}
          </Label>
          <input
            id="ty-color"
            type="color"
            value={ty.color}
            onChange={(e) => typography({ color: e.target.value })}
            className="h-7 w-12 cursor-pointer rounded border border-border bg-transparent"
          />
        </div>
        <Segmented
          label={t("align")}
          value={ty.align}
          onChange={(v) => typography({ align: v })}
          options={[
            { value: "left", label: t("left") },
            { value: "center", label: t("center") },
            { value: "right", label: t("right") },
          ]}
        />
        <Segmented
          label={t("position")}
          value={ty.verticalPosition}
          onChange={(v) => typography({ verticalPosition: v })}
          options={[
            { value: "top", label: t("top") },
            { value: "middle", label: t("middle") },
            { value: "bottom", label: t("bottom") },
          ]}
        />
        <Slider
          id="ty-line"
          label={t("lineHeight")}
          value={ty.lineHeight}
          min={1.2}
          max={2.4}
          step={0.05}
          onChange={(v) => typography({ lineHeight: v })}
          format={(v) => v.toFixed(2)}
        />
        <Slider
          id="ty-letter"
          label={t("letterSpacing")}
          value={ty.letterSpacing}
          min={-0.05}
          max={0.3}
          step={0.01}
          onChange={(v) => typography({ letterSpacing: v })}
          format={(v) => `${v.toFixed(2)}em`}
        />
        <Slider
          id="ty-width"
          label={t("width")}
          value={ty.maxWidth}
          min={40}
          max={100}
          step={1}
          onChange={(v) => typography({ maxWidth: v })}
          format={(v) => `${v}%`}
        />
        <Toggle
          id="ty-shadow"
          label={t("shadow")}
          checked={ty.shadow}
          onChange={(shadow) => typography({ shadow })}
        />
        <Toggle
          id="ty-box"
          label={t("textBox")}
          checked={ty.boxColor !== null && ty.boxOpacity > 0}
          onChange={(on) =>
            typography(
              on
                ? { boxColor: ty.boxColor ?? "#000000", boxOpacity: 0.55 }
                : { boxColor: null, boxOpacity: 0 },
            )
          }
        />
        {ty.boxColor !== null && ty.boxOpacity > 0 ? (
          <Slider
            id="ty-box-opacity"
            label={t("boxOpacity")}
            value={ty.boxOpacity}
            min={0.05}
            max={1}
            step={0.05}
            onChange={(v) => typography({ boxOpacity: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
        ) : null}
        <Toggle
          id="ty-secondary"
          label={t("secondary")}
          checked={ty.secondary === "title"}
          onChange={(on) => typography({ secondary: on ? "title" : "none" })}
        />
      </Section>

      <Section title={t("footer")}>
        <div className={cn("grid gap-3", !churchName && "opacity-60")}>
          <label
            htmlFor="footer-enabled"
            className="flex cursor-pointer items-center justify-between gap-3 text-xs text-text-secondary"
          >
            {t("footerToggle")}
            <input
              id="footer-enabled"
              type="checkbox"
              role="switch"
              disabled={!churchName}
              checked={theme.footer.enabled && Boolean(churchName)}
              onChange={(e) =>
                onTheme({ ...theme, footer: { ...theme.footer, enabled: e.target.checked } })
              }
              className="size-4 accent-[var(--accent)]"
              data-testid="footer-toggle"
            />
          </label>
          {churchName ? (
            <>
              <p className="truncate text-xs text-text-muted" lang="am">
                {churchName}
              </p>
              {theme.footer.enabled ? (
                <Segmented
                  label={t("footerAlign")}
                  value={theme.footer.align}
                  onChange={(align) => onTheme({ ...theme, footer: { ...theme.footer, align } })}
                  options={[
                    { value: "left", label: t("left") },
                    { value: "center", label: t("center") },
                    { value: "right", label: t("right") },
                  ]}
                />
              ) : null}
            </>
          ) : (
            <p className="text-xs text-text-muted">{t("footerNeedsChurch")}</p>
          )}
        </div>
      </Section>

      <Section title={t("screen")}>
        <div className="grid gap-1">
          <Label htmlFor="aspect" className="text-xs font-normal text-text-secondary">
            {t("aspect")}
          </Label>
          <Select
            value={preset?.id ?? "custom"}
            onValueChange={(v) => {
              const p = ASPECT_PRESETS.find((a) => a.id === v);
              if (p) onTheme({ ...theme, aspect: p.aspect });
            }}
          >
            <SelectTrigger id="aspect" className="h-9" data-testid="aspect-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ASPECT_PRESETS.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.led ? `${p.id} · ${t("led")}` : p.id}
                </SelectItem>
              ))}
              {!preset ? (
                <SelectItem value="custom">{`${t("custom")} ${aspectId(theme.aspect)}`}</SelectItem>
              ) : null}
            </SelectContent>
          </Select>
          <div className="flex gap-1.5">
            <input
              aria-label={t("custom")}
              value={custom}
              placeholder={t("customPlaceholder")}
              onChange={(e) => {
                setCustom(e.target.value);
                setCustomInvalid(false);
              }}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              onBlur={() => {
                if (!custom.trim()) return;
                const aspect = parseAspect(custom);
                if (aspect) onTheme({ ...theme, aspect });
                else setCustomInvalid(true);
              }}
              className="h-8 w-full rounded-md border border-border bg-surface px-2 text-xs"
            />
          </div>
          {customInvalid ? <span className="text-xs text-danger">{t("customInvalid")}</span> : null}
        </div>
        <Slider
          id="safe-area"
          label={t("safeArea")}
          value={theme.safeArea}
          min={0}
          max={15}
          step={1}
          onChange={(v) => onTheme({ ...theme, safeArea: v })}
          format={(v) => `${v}%`}
        />
        <Slider
          id="lines-per-slide"
          label={t("linesPerSlide")}
          value={linesPerSlide}
          min={1}
          max={8}
          step={1}
          onChange={onLinesPerSlide}
        />
        <div className="grid gap-1">
          <Label htmlFor="transition" className="text-xs font-normal text-text-secondary">
            {t("transition")}
          </Label>
          <Select
            value={theme.transition}
            onValueChange={(v) => onTheme({ ...theme, transition: v as Theme["transition"] })}
          >
            <SelectTrigger id="transition" className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TRANSITIONS.map((tr) => (
                <SelectItem key={tr} value={tr}>
                  {t(`transitions.${tr}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Section>
    </div>
  );
}
