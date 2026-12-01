import { siteConfig } from "@/lib/config";
import { cn } from "@/lib/utils";

import { CrossMark } from "./cross-mark";

/** Wordmark: a small cross, the Amharic name and the Latin name beside it. */
export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-2 font-semibold", className)}>
      <span
        aria-hidden
        className="flex size-7 items-center justify-center self-center rounded-md bg-accent text-accent-foreground"
      >
        <CrossMark className="size-[18px]" />
      </span>
      <span lang="am" className="text-lg">
        {siteConfig.nameAm}
      </span>
      <span lang="en" className="text-sm font-medium text-text-muted">
        {siteConfig.name}
      </span>
    </span>
  );
}
