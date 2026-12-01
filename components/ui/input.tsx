import * as React from "react";

import { cn } from "@/lib/utils";

export const fieldBase =
  "w-full rounded-md border border-border bg-surface-sunken px-3 text-base text-text-primary shadow-sm transition-colors duration-(--duration-fast) placeholder:text-text-muted hover:border-border-strong focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring/40 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger sm:text-sm";

// Browsers (Edge autofill) and password-manager extensions add attributes such as
// `fdprocessedid` to form controls before React hydrates. Ignore those on this element only.
export function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      type={type}
      suppressHydrationWarning
      className={cn(fieldBase, "h-10", className)}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      suppressHydrationWarning
      className={cn(fieldBase, "min-h-24 py-2 leading-relaxed", className)}
      {...props}
    />
  );
}

/** Hidden form value (same hydration protection as the visible controls). */
export function HiddenField(props: Omit<React.ComponentProps<"input">, "type">) {
  return <input type="hidden" suppressHydrationWarning {...props} />;
}
