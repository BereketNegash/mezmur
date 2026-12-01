"use client";

import {
  AlertTriangleIcon,
  CheckIcon,
  CloudOffIcon,
  LoaderIcon,
  PencilLineIcon,
  RotateCwIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";

import type { SaveStatus } from "@/components/songs/editor/use-autosave";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STATUS_ICON: Record<SaveStatus, typeof CheckIcon> = {
  saved: CheckIcon,
  saving: LoaderIcon,
  unsaved: PencilLineIcon,
  offline: CloudOffIcon,
  error: AlertTriangleIcon,
  needsTitle: PencilLineIcon,
  notAllowed: AlertTriangleIcon,
  conflict: AlertTriangleIcon,
};

/** Autosave status line shared by the song editor and the service planner. */
export function SaveIndicator({
  status,
  onRetry,
  labels,
}: {
  status: SaveStatus;
  onRetry: () => void;
  /** Overrides for statuses whose wording depends on what is being edited. */
  labels?: Partial<Record<SaveStatus, string>>;
}) {
  const t = useTranslations("editor");
  const Icon = STATUS_ICON[status];
  const bad =
    status === "error" || status === "notAllowed" || status === "offline" || status === "conflict";
  return (
    <span
      role="status"
      aria-live="polite"
      data-testid="save-status"
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 text-sm",
        bad ? "text-warning" : "text-text-muted",
        status === "saved" && "text-success",
      )}
    >
      <Icon aria-hidden className={cn("size-4", status === "saving" && "animate-spin")} />
      {labels?.[status] ?? t(`status.${status}`)}
      {status === "error" ? (
        <Button variant="link" size="sm" className="h-auto" onClick={onRetry}>
          <RotateCwIcon aria-hidden />
          {t("retry")}
        </Button>
      ) : null}
    </span>
  );
}
