"use client";

import { AlertTriangleIcon, CloudDownloadIcon, MonitorPlayIcon, Trash2Icon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { STUDIO_SHELL } from "@/lib/offline/constants";
import { downloadService, removeDownload, type AssetResult } from "@/lib/offline/download";
import { isStale, type OfflinePackage } from "@/lib/offline/package";
import { getPackage, offlineSupported } from "@/lib/offline/store";
import { cn } from "@/lib/utils";

/**
 * "Download for offline" (Spec §9.8): downloads, verifies by reading everything back, and
 * only then says "Ready offline ✓". Lists any file that failed.
 */
export function OfflineDownload({
  serviceId,
  updatedAt,
  compact = false,
}: {
  serviceId: string;
  /** The service's current `updated_at`, to notice a stale download. */
  updatedAt: string | null;
  compact?: boolean;
}) {
  const t = useTranslations("offline");
  const format = useFormatter();
  const [pkg, setPkg] = useState<OfflinePackage | null | undefined>(undefined);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failures, setFailures] = useState<AssetResult[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);

  const refresh = useCallback(
    async () => setPkg((await getPackage(serviceId)) ?? null),
    [serviceId],
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only capability check
    setSupported(offlineSupported());
    void refresh();
  }, [refresh]);

  const download = async () => {
    setProblem(null);
    setFailures([]);
    setProgress({ done: 0, total: 1 });
    const result = await downloadService(serviceId, (done, total) => setProgress({ done, total }));
    setProgress(null);
    setPkg(result.pkg ?? (await getPackage(serviceId)) ?? null);
    if (result.ok) return void toast.success(t("ready"));
    if (result.problem === "unsupported") setProblem(t("unsupported"));
    else if (result.problem === "notFound") setProblem(t("notFound"));
    else setFailures(result.results.filter((r) => !r.ok));
  };

  const remove = async () => {
    await removeDownload(serviceId);
    setPkg(null);
    setFailures([]);
    toast.success(t("removed"));
  };

  if (!supported)
    return compact ? null : <p className="text-xs text-text-muted">{t("unsupported")}</p>;
  if (pkg === undefined) return null;

  const ready = Boolean(pkg?.verifiedAt);
  const stale = ready && updatedAt !== null && isStale(pkg!, updatedAt);
  const busy = progress !== null;

  return (
    <div
      className={cn("grid gap-2", compact && "justify-items-end")}
      data-testid="offline-download"
    >
      <div className="flex flex-wrap items-center gap-2">
        {ready ? (
          <span
            className={cn(
              "inline-flex items-center gap-1 text-sm",
              stale ? "text-warning" : "text-success",
            )}
            data-testid="offline-status"
            data-status={stale ? "stale" : "ready"}
          >
            {stale ? <AlertTriangleIcon aria-hidden className="size-4" /> : null}
            {stale
              ? t("stale")
              : compact
                ? t("ready")
                : t("readySince", {
                    date: format.dateTime(new Date(pkg!.verifiedAt!), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }),
                  })}
          </span>
        ) : pkg ? (
          <span
            className="text-sm text-warning"
            data-testid="offline-status"
            data-status="incomplete"
          >
            {t("notVerified")}
          </span>
        ) : null}
        {busy ? (
          <span
            className="text-sm text-text-secondary"
            role="status"
            data-testid="offline-progress"
          >
            {progress.done >= progress.total ? t("verifying") : t("downloading", progress)}
          </span>
        ) : null}
        {!ready || stale || !compact ? (
          <Button
            size="sm"
            variant={ready && !stale ? "ghost" : "secondary"}
            onClick={() => void download()}
            loading={busy}
            data-testid="offline-download-button"
          >
            <CloudDownloadIcon aria-hidden />
            {pkg ? t("downloadAgain") : t("download")}
          </Button>
        ) : null}
        {ready && !compact ? (
          <>
            <a
              href={`${STUDIO_SHELL}?service=${serviceId}`}
              className={buttonVariants({ size: "sm", variant: "secondary" })}
              data-testid="present-offline"
            >
              <MonitorPlayIcon aria-hidden />
              {t("presentOffline")}
            </a>
            <Button size="sm" variant="ghost" onClick={() => void remove()} disabled={busy}>
              <Trash2Icon aria-hidden />
              {t("remove")}
            </Button>
          </>
        ) : null}
      </div>
      {problem ? (
        <p className="text-sm text-warning" role="alert">
          {problem}
        </p>
      ) : null}
      {failures.length ? (
        <div
          className="rounded-md border border-warning/40 bg-warning-soft p-3 text-sm text-warning"
          role="alert"
          data-testid="offline-failures"
        >
          <p>{t("failedTitle")}</p>
          <ul className="mt-1 list-disc ps-5">
            {failures.slice(0, 12).map((f) => (
              <li key={f.asset.url}>
                {t(`assetKinds.${f.asset.kind}`)}: <code className="text-xs">{f.asset.url}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
