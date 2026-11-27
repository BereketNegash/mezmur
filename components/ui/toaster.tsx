"use client";

import { Toaster as Sonner, toast } from "sonner";

export { toast };

export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      theme="dark"
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "!bg-surface-overlay !text-text-primary !border-border !shadow-lg !rounded-lg !font-sans",
          description: "!text-text-secondary",
        },
      }}
    />
  );
}
