import NextLink from "next/link";

import { fontVariables } from "@/lib/fonts";

// Requests that don't match any locale (rare: the proxy adds a locale prefix to
// everything else). Shown bilingually because no locale is known here.
export default function GlobalNotFound() {
  return (
    <html lang="am" dir="ltr" className={fontVariables}>
      <body className="flex min-h-dvh items-center justify-center p-6">
        <main className="grid max-w-md gap-3 text-center">
          <h1 className="text-2xl font-semibold">ገጹ አልተገኘም · Page not found</h1>
          <p className="text-text-secondary">
            <NextLink className="text-accent-text underline underline-offset-4" href="/am">
              ወደ መነሻ ገጽ
            </NextLink>{" "}
            ·{" "}
            <NextLink
              className="text-accent-text underline underline-offset-4"
              href="/en"
              lang="en"
            >
              Go home
            </NextLink>
          </p>
        </main>
      </body>
    </html>
  );
}
