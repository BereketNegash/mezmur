import { AlertTriangleIcon, type LucideIcon } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

/** Empty data view: a helpful message and (usually) one primary action. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-12 text-center",
        className,
      )}
    >
      {Icon ? (
        <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <Icon aria-hidden className="size-6" />
        </span>
      ) : null}
      <h2 className="text-lg font-semibold">{title}</h2>
      {description ? <p className="max-w-md text-sm text-text-secondary">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** Error data view: what went wrong and a way to retry. */
export function ErrorState({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-danger/30 bg-danger-soft px-6 py-12 text-center",
        className,
      )}
    >
      <AlertTriangleIcon aria-hidden className="size-8 text-danger" />
      <h2 className="text-lg font-semibold">{title}</h2>
      {description ? <p className="max-w-md text-sm text-text-secondary">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** Inline form-level message. */
export function Alert({
  variant = "danger",
  className,
  ...props
}: React.ComponentProps<"div"> & { variant?: "danger" | "warning" | "success" | "info" }) {
  return (
    <div
      role={variant === "danger" ? "alert" : "status"}
      className={cn(
        "rounded-md border px-3 py-2.5 text-sm",
        variant === "danger" && "border-danger/30 bg-danger-soft text-danger",
        variant === "warning" && "border-warning/30 bg-warning-soft text-warning",
        variant === "success" && "border-success/30 bg-success-soft text-success",
        variant === "info" && "border-accent/30 bg-accent-soft text-accent-text",
        className,
      )}
      {...props}
    />
  );
}
