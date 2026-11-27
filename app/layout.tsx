import type { ReactNode } from "react";

import "./globals.css";

// The <html> element is rendered by app/[locale]/layout.tsx (and, later, by the studio
// and display root layouts). This file exists so app/not-found.tsx has a parent.
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
