"use client";

import { CopyIcon, MonitorPlayIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { OfflineDownload } from "@/components/offline/offline-download";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { Link, useRouter } from "@/i18n/navigation";
import { copyServiceAction } from "@/lib/services/actions";
import type { ServiceSummary } from "@/lib/services/queries";

/** Calendar date (YYYY-MM-DD) shown in the viewer's language without time-zone shifts. */
export function useServiceDate() {
  const format = useFormatter();
  const t = useTranslations("services");
  return (date: string | null) =>
    date
      ? format.dateTime(new Date(`${date}T12:00:00Z`), {
          weekday: "short",
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        })
      : t("noDate");
}

export function ServiceList({
  heading,
  services,
  canPlan,
}: {
  heading: string;
  services: ServiceSummary[];
  canPlan: boolean;
}) {
  const t = useTranslations("services");
  const formatDate = useServiceDate();
  const [copying, setCopying] = useState<ServiceSummary | null>(null);

  return (
    <section className="grid gap-2" aria-label={heading}>
      <h2 className="text-sm font-semibold text-text-secondary">{heading}</h2>
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {services.map((s) => (
          <li
            key={s.id}
            className="flex flex-wrap items-center gap-3 px-4 py-3"
            data-testid="service-row"
          >
            <Link href={`/services/${s.id}`} className="min-w-0 flex-1 hover:underline">
              <span className="block truncate font-medium">{s.title}</span>
              <span className="text-sm text-text-muted">
                {formatDate(s.date)} · {t("items", { count: s.itemCount })}
              </span>
            </Link>
            <OfflineDownload serviceId={s.id} updatedAt={s.updatedAt} compact />
            <Badge variant={s.status === "ready" ? "success" : "neutral"}>
              {t(`status.${s.status}`)}
            </Badge>
            {canPlan ? (
              <Button variant="ghost" size="sm" onClick={() => setCopying(s)}>
                <CopyIcon aria-hidden />
                {t("copy")}
              </Button>
            ) : null}
            <a
              href={`/studio/${s.id}`}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
              data-testid="present-service"
            >
              <MonitorPlayIcon aria-hidden />
              {t("present")}
            </a>
          </li>
        ))}
      </ul>
      <CopyServiceDialog service={copying} onClose={() => setCopying(null)} />
    </section>
  );
}

function nextWeek(date: string | null): string {
  const base = date ? new Date(`${date}T12:00:00Z`) : new Date();
  const today = new Date();
  // Default to the same weekday after the source date, but never in the past.
  do base.setUTCDate(base.getUTCDate() + 7);
  while (base < today);
  return base.toISOString().slice(0, 10);
}

export function CopyServiceDialog({
  service,
  onClose,
}: {
  service: Pick<ServiceSummary, "id" | "title" | "date"> | null;
  onClose: () => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [date, setDate] = useState("");
  const [pending, startTransition] = useTransition();
  const [openFor, setOpenFor] = useState<string | null>(null);
  if (service && openFor !== service.id) {
    setOpenFor(service.id);
    setDate(nextWeek(service.date));
  }

  const copy = () =>
    service &&
    startTransition(async () => {
      const result = await copyServiceAction(service.id, date);
      if (!result.ok) {
        toast.error(t("common.errors.generic"));
        return;
      }
      toast.success(t("services.copied"));
      onClose();
      router.push(`/services/${result.id}`);
    });

  return (
    <Dialog
      open={service !== null}
      onOpenChange={(open) => {
        if (!open) {
          setOpenFor(null);
          onClose();
        }
      }}
    >
      <DialogContent closeLabel={t("common.close")}>
        <DialogHeader>
          <DialogTitle>{t("services.copyTitle", { title: service?.title ?? "" })}</DialogTitle>
          <DialogDescription>{t("services.copyDescription")}</DialogDescription>
        </DialogHeader>
        <FormField id="copy-date" label={t("services.copyDate")}>
          {(aria) => (
            <Input
              {...aria}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              data-testid="copy-date"
            />
          )}
        </FormField>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button onClick={copy} loading={pending} data-testid="copy-confirm">
            <CopyIcon aria-hidden />
            {t("services.copy")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
