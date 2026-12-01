"use client";

import { MonitorIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert } from "@/components/ui/states";
import { DISPLAY_SHELL } from "@/lib/offline/constants";
import type { ConnectionStatus } from "@/lib/presentation/display-model";
import { cn } from "@/lib/utils";

interface ScreenDetailed extends Screen {
  availLeft: number;
  availTop: number;
  isPrimary: boolean;
}

interface ScreenDetails {
  screens: ScreenDetailed[];
  currentScreen: ScreenDetailed;
}

type WindowWithScreens = Window & { getScreenDetails?: () => Promise<ScreenDetails> };

const STATUS_STYLE: Record<ConnectionStatus, string> = {
  none: "bg-surface-hover text-text-muted",
  connected: "bg-success-soft text-success",
  reconnecting: "bg-warning-soft text-warning",
  disconnected: "bg-danger-soft text-danger",
};

/**
 * Opens the audience window. With the Window Management API (Chromium) and a second
 * screen, the window is placed on that screen; otherwise we explain how to move it.
 */
export function DisplayButton({
  session,
  status,
  offline = false,
}: {
  session: string;
  status: ConnectionStatus;
  /** Open the display page that is saved for offline use. */
  offline?: boolean;
}) {
  const t = useTranslations("studio.display");
  const [help, setHelp] = useState<null | "placed" | "manual" | "blocked">(null);
  const url = offline ? `${DISPLAY_SHELL}?session=${session}` : `/display/${session}`;

  const open = async () => {
    const w = window as WindowWithScreens;
    if (typeof w.getScreenDetails === "function") {
      try {
        const details = await w.getScreenDetails();
        const others = details.screens.filter((s) => s !== details.currentScreen);
        const target = others.find((s) => !s.isPrimary) ?? others[0];
        if (target) {
          const popup = window.open(
            url,
            `mezmur-display-${session}`,
            `popup,left=${target.availLeft},top=${target.availTop},width=${target.availWidth},height=${target.availHeight}`,
          );
          setHelp(popup ? "placed" : "blocked");
          return;
        }
      } catch {
        // Permission declined or not available: fall back to a normal window.
      }
    }
    const popup = window.open(url, `mezmur-display-${session}`, "popup,width=1280,height=720");
    setHelp(popup ? "manual" : "blocked");
  };

  return (
    <>
      <span
        role="status"
        data-testid="display-status"
        data-status={status}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap",
          STATUS_STYLE[status],
        )}
      >
        <span className="size-1.5 rounded-full bg-current" aria-hidden />
        {t(`status.${status}`)}
      </span>
      <Button size="sm" onClick={() => void open()} data-testid="open-display">
        <MonitorIcon aria-hidden />
        {t("open")}
      </Button>
      <Dialog open={help !== null} onOpenChange={(o) => !o && setHelp(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("helpTitle")}</DialogTitle>
          </DialogHeader>
          {help === "placed" ? <Alert variant="success">{t("placed")}</Alert> : null}
          {help === "blocked" ? <Alert>{t("popupBlocked")}</Alert> : null}
          {help !== "placed" ? (
            <ol className="grid list-decimal gap-2 pl-5 text-sm text-text-secondary">
              <li>{t("steps.connect")}</li>
              <li>{t("steps.drag")}</li>
              <li>{t("steps.fullscreen")}</li>
            </ol>
          ) : null}
          <p className="text-xs text-text-muted">{t("note")}</p>
          {help === "blocked" ? (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="text-sm text-accent-text underline underline-offset-4"
            >
              {t("openInTab")}
            </a>
          ) : null}
          <DialogFooter>
            <Button onClick={() => setHelp(null)}>{t("close")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
