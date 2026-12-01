"use client";

import { ImageUpIcon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";

import { CrossMark } from "@/components/layout/cross-mark";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { removeLogoAction } from "@/lib/media/actions";
import { formatBytes, uploadMedia } from "@/lib/media/upload-client";
import { setDefaultThemeAction } from "@/lib/themes/actions";

/** Church logo (projector logo screen) and default studio theme. Owners and admins edit. */
export function ChurchBranding({
  organizationId,
  logoUrl: initialLogo,
  themes,
  defaultThemeId: initialDefault,
  canEdit,
  maxImageBytes,
}: {
  organizationId: string;
  logoUrl: string | null;
  themes: { id: string; name: string }[];
  defaultThemeId: string | null;
  canEdit: boolean;
  maxImageBytes: number;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const [logoUrl, setLogoUrl] = useState(initialLogo);
  const [defaultThemeId, setDefaultThemeId] = useState(initialDefault);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();

  const upload = async (file: File) => {
    setUploading(true);
    const result = await uploadMedia(file, organizationId, "logo");
    setUploading(false);
    if (!result.ok) return void toast.error(t(`media.${result.error}`));
    setLogoUrl(result.logoUrl ?? null);
    toast.success(t("church.branding.logoSaved"));
  };

  const removeLogo = () =>
    startTransition(async () => {
      if (!(await removeLogoAction(organizationId)).ok)
        return void toast.error(t("common.errors.generic"));
      setLogoUrl(null);
      toast.success(t("church.branding.logoRemoved"));
    });

  const chooseTheme = (value: string) =>
    startTransition(async () => {
      const id = value === "none" ? null : value;
      if (!(await setDefaultThemeAction(organizationId, id)).ok)
        return void toast.error(t("common.errors.generic"));
      setDefaultThemeId(id);
      toast.success(t("studio.appearance.defaultSet"));
    });

  return (
    <Card data-testid="church-branding">
      <CardHeader>
        <CardTitle>{t("church.branding.title")}</CardTitle>
        <CardDescription>{t("church.branding.description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 sm:grid-cols-2">
        <div className="grid content-start gap-3">
          <span className="text-sm font-medium">{t("church.branding.logo")}</span>
          <div className="flex h-36 items-center justify-center rounded-lg border border-border bg-[#0b1030] p-4">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
              <img
                src={logoUrl}
                alt={t("church.branding.logo")}
                className="max-h-full max-w-full object-contain"
                data-testid="church-logo"
              />
            ) : (
              <CrossMark variant="gold" className="size-20" />
            )}
          </div>
          {!logoUrl ? (
            <p className="text-xs text-text-muted">{t("church.branding.noLogo")}</p>
          ) : null}
          {canEdit ? (
            <div className="grid gap-2">
              <input
                ref={input}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                tabIndex={-1}
                data-testid="logo-input"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void upload(file);
                }}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={uploading}
                  onClick={() => input.current?.click()}
                >
                  <ImageUpIcon aria-hidden />
                  {logoUrl ? t("church.branding.replaceLogo") : t("church.branding.uploadLogo")}
                </Button>
                {logoUrl ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-danger"
                    onClick={removeLogo}
                    disabled={pending}
                  >
                    <Trash2Icon aria-hidden />
                    {t("church.branding.removeLogo")}
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-text-muted">
                {t("church.branding.logoHint", { size: formatBytes(maxImageBytes, locale) })}
              </p>
            </div>
          ) : null}
        </div>

        <div className="grid content-start gap-2">
          <FormField id="default-theme" label={t("church.branding.defaultTheme")}>
            {(aria) => (
              <Select
                value={defaultThemeId ?? "none"}
                onValueChange={chooseTheme}
                disabled={!canEdit || pending || themes.length === 0}
              >
                <SelectTrigger {...aria} data-testid="default-theme">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("church.branding.noDefault")}</SelectItem>
                  {themes.map((th) => (
                    <SelectItem key={th.id} value={th.id}>
                      {th.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </FormField>
          {themes.length === 0 ? (
            <p className="text-xs text-text-muted">{t("church.branding.noThemesYet")}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
