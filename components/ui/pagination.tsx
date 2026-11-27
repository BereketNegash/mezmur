import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { buttonVariants } from "./button";

/**
 * Previous/next pagination driven by URLs. `hrefFor(page)` builds each link; links are
 * omitted (not rendered disabled) at the ends.
 */
export function Pagination({
  page,
  totalPages,
  hrefFor,
  labels,
  className,
}: {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
  labels: { nav: string; previous: string; next: string; pageOf: string };
  className?: string;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav
      aria-label={labels.nav}
      className={cn("flex items-center justify-between gap-3", className)}
    >
      {page > 1 ? (
        <a
          href={hrefFor(page - 1)}
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          <ChevronLeftIcon aria-hidden />
          {labels.previous}
        </a>
      ) : (
        <span />
      )}
      <span className="text-sm text-text-muted" aria-current="page">
        {labels.pageOf}
      </span>
      {page < totalPages ? (
        <a
          href={hrefFor(page + 1)}
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          {labels.next}
          <ChevronRightIcon aria-hidden />
        </a>
      ) : (
        <span />
      )}
    </nav>
  );
}
