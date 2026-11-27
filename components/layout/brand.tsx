import { siteConfig } from "@/lib/config";
import { cn } from "@/lib/utils";

/** Wordmark: Amharic name with the Latin name beside it. */
export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-2 font-semibold", className)}>
      <span
        aria-hidden
        className="flex size-7 items-center justify-center self-center rounded-md bg-accent text-sm text-accent-foreground"
      >
        መ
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
