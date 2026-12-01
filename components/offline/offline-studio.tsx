"use client";

import { CheckCircle2Icon, MonitorPlayIcon, Trash2Icon, WifiOffIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Brand } from "@/components/layout/brand";
import { Studio } from "@/components/studio/studio";
import { Button, buttonVariants } from "@/components/ui/button";
import { STUDIO_SHELL } from "@/lib/offline/constants";
import { removeDownload } from "@/lib/offline/download";
import type { OfflinePackage } from "@/lib/offline/package";
import { getPackage, listPackages } from "@/lib/offline/store";

const NO_PERMISSIONS = { canPresent: false, canUpload: false, canSetDefault: false };

/**
 * The studio for downloaded services (Spec §9.8). Everything comes from this computer:
 * the page and app files from the cache, the service, songs and media from IndexedDB.
 * Without `?service=`, lists what is downloaded.
 */
export function OfflineStudio() {
  const [state, setState] = useState<
    | { view: "loading" }
    | { view: "list"; packages: OfflinePackage[] }
    | { view: "missing" }
    | { view: "studio"; pkg: OfflinePackage }
  >({ view: "loading" });

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("service");
    void (async () => {
      if (!id) return setState({ view: "list", packages: await listPackages() });
      const pkg = await getPackage(id);
      setState(pkg?.verifiedAt ? { view: "studio", pkg } : { view: "missing" });
    })();
  }, []);

  if (state.view === "studio")
    return (
      <Studio
        workspace={state.pkg.workspace}
        service={state.pkg.service}
        addSongId={null}
        media={state.pkg.media}
        permissions={NO_PERMISSIONS}
        offline={{ songs: state.pkg.songs }}
      />
    );
  return (
    <OfflineList
      state={state}
      onRemoved={(id) =>
        setState((s) =>
          s.view === "list"
            ? { view: "list", packages: s.packages.filter((p) => p.serviceId !== id) }
            : s,
        )
      }
    />
  );
}

function OfflineList({
  state,
  onRemoved,
}: {
  state: { view: "loading" } | { view: "missing" } | { view: "list"; packages: OfflinePackage[] };
  onRemoved: (serviceId: string) => void;
}) {
  const t = useTranslations("offline");
  const format = useFormatter();
  const date = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="h-dvh overflow-y-auto">
      <div className="mx-auto grid max-w-2xl gap-6 px-4 py-10">
        <Brand />
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <WifiOffIcon aria-hidden className="size-6 text-accent-text" />
            {t("hubTitle")}
          </h1>
          <p className="text-text-secondary">{t("hubDescription")}</p>
        </div>
        {state.view === "missing" ? (
          <p
            className="rounded-md border border-warning/40 bg-warning-soft p-3 text-warning"
            role="alert"
          >
            {t("missing")}{" "}
            <a href={STUDIO_SHELL} className="underline">
              {t("backToList")}
            </a>
          </p>
        ) : null}
        {state.view === "list" ? (
          state.packages.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border-strong p-6 text-center text-text-secondary">
              {t("hubEmpty")}
            </p>
          ) : (
            <ul className="grid gap-2" data-testid="offline-list">
              {state.packages.map((pkg) => (
                <li
                  key={pkg.serviceId}
                  className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3"
                  data-testid="offline-item"
                >
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate font-medium">{pkg.title}</span>
                    <span className="text-sm text-text-muted">
                      {pkg.workspace.name} · {t("hubDownloaded", { date: date(pkg.downloadedAt) })}
                    </span>
                  </span>
                  {pkg.verifiedAt ? (
                    <CheckCircle2Icon aria-label={t("ready")} className="size-5 text-success" />
                  ) : null}
                  <a
                    href={`${STUDIO_SHELL}?service=${pkg.serviceId}`}
                    className={buttonVariants({ size: "sm" })}
                  >
                    <MonitorPlayIcon aria-hidden />
                    {t("presentOffline")}
                  </a>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await removeDownload(pkg.serviceId);
                      onRemoved(pkg.serviceId);
                    }}
                  >
                    <Trash2Icon aria-hidden />
                    {t("remove")}
                  </Button>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </div>
    </div>
  );
}
