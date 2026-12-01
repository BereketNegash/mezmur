import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { fontVariables } from "@/lib/fonts";
import { RegisterServiceWorker } from "@/components/pwa/register-service-worker";

export const metadata: Metadata = {
  title: "Mezmur — display",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

/** Audience window: no app chrome, black page, just the stage. */
export default function DisplayLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="am" dir="ltr" className={fontVariables}>
      <body className="h-dvh overflow-hidden bg-black text-white">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
