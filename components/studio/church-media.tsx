"use client";

import { FilmIcon, StarIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { deleteBackgroundAction, setFavoriteBackgroundAction } from "@/lib/media/actions";
import type { SavedTheme, StudioMedia, UploadedBackground } from "@/lib/media/queries";
import { formatBytes, uploadMedia } from "@/lib/media/upload-client";
import { backgroundById } from "@/lib/presentation/backgrounds";
import { resolveTheme } from "@/lib/presentation/resolve";
import type { Theme } from "@/lib/presentation/schema";
import { deleteThemeAction, saveThemeAction, setDefaultThemeAction } from "@/lib/themes/actions";
import { cn } from "@/lib/utils";

export interface MediaPermissions {
  /** Save themes, star backgrounds, change singing orders (editors and operators). */
  canPresent: boolean;
  /** Upload and delete backgrounds (owners, admins, worship leaders). */
  canUpload: boolean;
  /** Choose the church default theme (owners and admins). */
  canSetDefault: boolean;
}

type SetMedia = (update: (m: StudioMedia) => StudioMedia) => void;

/** Saved church themes: apply, save the current look, update, delete, make default. */
export function ChurchThemes({
  organizationId,
  theme,
  media,
  setMedia,
  permissions,
  onApply,
}: {
  organizationId: string;
  theme: Theme;
  media: StudioMedia;
  setMedia: SetMedia;
  permissions: MediaPermissions;
  onApply: (theme: Theme) => void;
}) {
  const t = useTranslations("studio.appearance");
  const tc = useTranslations("common");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();
  const active = media.themes.find((s) => s.id === activeId) ?? null;

  const apply = (saved: SavedTheme) => {
    setActiveId(saved.id);
    // A theme is the look; the screen shape and margins belong to this projector.
    onApply({
      ...resolveTheme(saved.theme, media.uploads),
      aspect: theme.aspect,
      safeArea: theme.safeArea,
    });
  };

  const save = (id: string | null, themeName: string) =>
    startTransition(async () => {
      const result = await saveThemeAction({ id, organizationId, name: themeName, theme });
      if (!result.ok) return void toast.error(tc("errors.generic"));
      const saved: SavedTheme = { id: result.id, name: themeName.trim(), theme };
      setMedia((m) => ({
        ...m,
        themes: [...m.themes.filter((s) => s.id !== result.id), saved].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      }));
      setActiveId(result.id);
      setNaming(false);
      setName("");
      toast.success(t("themeSaved"));
    });

  const remove = (saved: SavedTheme) =>
    startTransition(async () => {
      if (!(await deleteThemeAction(saved.id)).ok) return void toast.error(tc("errors.generic"));
      setMedia((m) => ({
        ...m,
        themes: m.themes.filter((s) => s.id !== saved.id),
        defaultThemeId: m.defaultThemeId === saved.id ? null : m.defaultThemeId,
      }));
      setActiveId(null);
      toast.success(t("themeDeleted"));
    });

  const setDefault = (id: string | null) =>
    startTransition(async () => {
      if (!(await setDefaultThemeAction(organizationId, id)).ok)
        return void toast.error(tc("errors.generic"));
      setMedia((m) => ({ ...m, defaultThemeId: id }));
      toast.success(t("defaultSet"));
    });

  return (
    <div className="grid gap-2" data-testid="church-themes">
      {media.themes.length === 0 ? (
        <p className="text-xs text-text-muted">{t("noThemes")}</p>
      ) : (
        <div className="grid gap-1">
          {media.themes.map((saved) => (
            <button
              key={saved.id}
              type="button"
              onClick={() => apply(saved)}
              aria-pressed={activeId === saved.id}
              aria-label={t("apply", { name: saved.name })}
              data-testid="church-theme"
              className={cn(
                "flex items-center gap-2 rounded-md border border-border px-2 py-1.5 text-left text-xs hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring",
                activeId === saved.id && "border-accent bg-accent-soft",
              )}
            >
              <ThemeSwatch theme={saved.theme} uploads={media.uploads} />
              <span className="min-w-0 flex-1 truncate">{saved.name}</span>
              {media.defaultThemeId === saved.id ? (
                <Badge className="px-1 py-0 text-[10px]">{t("churchDefault")}</Badge>
              ) : null}
            </button>
          ))}
        </div>
      )}
      {permissions.canPresent ? (
        naming ? (
          <form
            className="flex gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) save(null, name);
            }}
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("themeName")}
              aria-label={t("themeName")}
              maxLength={80}
              autoFocus
              className="h-8 text-xs"
              data-testid="theme-name"
            />
            <Button type="submit" size="sm" loading={pending} data-testid="theme-save">
              {t("save")}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setNaming(false)}>
              {t("cancel")}
            </Button>
          </form>
        ) : (
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setNaming(true)}
              data-testid="theme-save-as"
            >
              {t("saveAs")}
            </Button>
            {active ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => save(active.id, active.name)}
                  disabled={pending}
                >
                  {t("update", { name: active.name })}
                </Button>
                {permissions.canSetDefault ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setDefault(media.defaultThemeId === active.id ? null : active.id)
                    }
                    disabled={pending}
                    data-testid="theme-make-default"
                  >
                    {media.defaultThemeId === active.id ? t("clearDefault") : t("makeDefault")}
                  </Button>
                ) : null}
                <IconButton
                  size="icon-sm"
                  label={t("deleteTheme", { name: active.name })}
                  onClick={() => remove(active)}
                  disabled={pending}
                >
                  <Trash2Icon />
                </IconButton>
              </>
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
}

/** Favourite and uploaded backgrounds, with upload and delete. */
export function ChurchBackgrounds({
  organizationId,
  theme,
  media,
  setMedia,
  permissions,
  onSelect,
}: {
  organizationId: string;
  theme: Theme;
  media: StudioMedia;
  setMedia: SetMedia;
  permissions: MediaPermissions;
  /** Chooses a background: a built-in id or an upload. */
  onSelect: (choice: { id: string } | UploadedBackground) => void;
}) {
  const t = useTranslations("studio.appearance");
  const tm = useTranslations("media");
  const tc = useTranslations("common");
  const locale = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const current = theme.background.id;
  const isFavorite = media.favorites.includes(current);
  const selectedUpload = media.uploads.find((u) => u.ref === current) ?? null;

  const toggleFavorite = () =>
    startTransition(async () => {
      const next = !isFavorite;
      if (!(await setFavoriteBackgroundAction(organizationId, current, next)).ok)
        return void toast.error(tc("errors.generic"));
      setMedia((m) => ({
        ...m,
        favorites: next ? [...m.favorites, current] : m.favorites.filter((f) => f !== current),
      }));
    });

  const upload = async (file: File) => {
    setUploading(true);
    const result = await uploadMedia(file, organizationId, "background");
    setUploading(false);
    if (!result.ok || !result.background) {
      toast.error(tm(result.ok ? "failed" : result.error));
      return;
    }
    const added = result.background;
    setMedia((m) => ({
      ...m,
      uploads: [added, ...m.uploads],
      usage: { ...m.usage, used: m.usage.used + added.fileSize },
    }));
    onSelect(added);
    toast.success(t("uploaded"));
  };

  const remove = (u: UploadedBackground) =>
    startTransition(async () => {
      if (!(await deleteBackgroundAction(u.id)).ok) return void toast.error(tc("errors.generic"));
      setMedia((m) => ({
        ...m,
        uploads: m.uploads.filter((x) => x.id !== u.id),
        favorites: m.favorites.filter((f) => f !== u.ref),
        usage: { ...m.usage, used: Math.max(0, m.usage.used - u.fileSize) },
      }));
      onSelect({ id: theme.background.fallback ?? "midnight-blue" });
      toast.success(t("backgroundDeleted"));
    });

  const thumb = (ref: string) => {
    const u = media.uploads.find((x) => x.ref === ref);
    if (u)
      return (
        <UploadThumb key={ref} upload={u} selected={current === ref} onClick={() => onSelect(u)} />
      );
    if (ref.startsWith("upload:")) return null;
    const b = backgroundById(ref);
    return (
      <button
        key={ref}
        type="button"
        aria-label={b.nameEn}
        aria-pressed={current === ref}
        onClick={() => onSelect({ id: ref })}
        className={cn(
          "aspect-video rounded-sm border border-border focus-visible:outline-2 focus-visible:outline-ring",
          current === ref && "ring-2 ring-accent ring-offset-1 ring-offset-surface-sunken",
        )}
        style={{ background: b.css, backgroundSize: b.pan ? "400% 400%" : undefined }}
      />
    );
  };

  return (
    <div className="grid gap-3">
      {media.favorites.length ? (
        <div className="grid gap-1" data-testid="bg-favorites">
          <span className="text-[11px] text-text-muted">{t("favorites")}</span>
          <div className="grid grid-cols-4 gap-1.5">{media.favorites.map(thumb)}</div>
        </div>
      ) : null}

      <div className="grid gap-1" data-testid="bg-uploads">
        <span className="text-[11px] text-text-muted">{t("uploads")}</span>
        {media.uploads.length ? (
          <div className="grid grid-cols-4 gap-1.5">{media.uploads.map((u) => thumb(u.ref))}</div>
        ) : (
          <p className="text-xs text-text-muted">{t("noUploads")}</p>
        )}
        {permissions.canUpload ? (
          <div className="grid gap-1 pt-1">
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
              className="sr-only"
              tabIndex={-1}
              data-testid="bg-upload-input"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void upload(file);
              }}
            />
            <Button
              size="sm"
              variant="secondary"
              loading={uploading}
              onClick={() => input.current?.click()}
              data-testid="bg-upload"
            >
              <UploadIcon aria-hidden />
              {uploading ? t("uploading") : t("upload")}
            </Button>
            <p className="text-[11px] text-text-muted">
              {t("uploadHint", {
                image: formatBytes(media.limits.imageBytes, locale),
                video: formatBytes(media.limits.videoBytes, locale),
              })}{" "}
              {t("usage", {
                used: formatBytes(media.usage.used, locale),
                limit: formatBytes(media.usage.limit, locale),
              })}
            </p>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1">
        {permissions.canPresent ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={toggleFavorite}
            disabled={pending}
            aria-pressed={isFavorite}
            data-testid="bg-favorite"
          >
            <StarIcon aria-hidden className={cn(isFavorite && "fill-current text-gold")} />
            {isFavorite ? t("unfavorite") : t("favorite")}
          </Button>
        ) : null}
        {selectedUpload && permissions.canUpload ? (
          <Button
            size="sm"
            variant="ghost"
            className="text-danger"
            onClick={() => remove(selectedUpload)}
            disabled={pending}
            data-testid="bg-delete"
          >
            <Trash2Icon aria-hidden />
            {t("deleteBackground")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function UploadThumb({
  upload,
  selected,
  onClick,
}: {
  upload: UploadedBackground;
  selected: boolean;
  onClick: () => void;
}) {
  const t = useTranslations("studio.appearance");
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={upload.name}
      title={upload.name}
      data-testid="bg-upload-thumb"
      className={cn(
        "relative aspect-video overflow-hidden rounded-sm border border-border bg-black focus-visible:outline-2 focus-visible:outline-ring",
        selected && "ring-2 ring-accent ring-offset-1 ring-offset-surface-sunken",
      )}
    >
      {upload.url && upload.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
        <img src={upload.url} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : upload.url ? (
        <video
          src={`${upload.url}#t=0.1`}
          muted
          preload="metadata"
          className="h-full w-full object-cover"
        />
      ) : null}
      {upload.kind === "video" ? (
        <span className="absolute right-0.5 bottom-0.5 rounded-sm bg-black/70 p-0.5 text-white">
          <FilmIcon aria-label={t("video")} className="size-3" />
        </span>
      ) : null}
    </button>
  );
}

/** A small preview of a theme's background (the uploaded image when there is one). */
function ThemeSwatch({ theme, uploads }: { theme: Theme; uploads: UploadedBackground[] }) {
  const upload = uploads.find((u) => u.ref === theme.background.id);
  const builtIn = backgroundById(
    upload ? (theme.background.fallback ?? theme.background.id) : theme.background.id,
  );
  return upload?.url && upload.kind === "image" ? (
    // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
    <img
      src={upload.url}
      alt=""
      className="h-5 w-8 shrink-0 rounded-sm border border-border object-cover"
    />
  ) : (
    <span
      aria-hidden
      className="h-5 w-8 shrink-0 rounded-sm border border-border"
      style={{ background: builtIn.css }}
    />
  );
}
