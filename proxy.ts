import { NextRequest, NextResponse } from "next/server";
import createIntlMiddleware from "next-intl/middleware";

import { isAppLocale, routing } from "@/i18n/routing";
import { refreshSession } from "@/lib/supabase/proxy";

const intl = createIntlMiddleware(routing);

/** Paths (after the locale prefix) that need a signed-in user. */
const PROTECTED_PREFIXES = ["/dashboard", "/library", "/songs", "/settings"];
/** Paths a signed-in user doesn't need; they're sent to the dashboard. */
const GUEST_ONLY_PREFIXES = ["/login", "/register"];

function matches(path: string, prefixes: string[]): boolean {
  return prefixes.some((p) => path === p || path.startsWith(`${p}/`));
}

function splitLocale(pathname: string): { locale: string | null; rest: string } {
  const [, first, ...rest] = pathname.split("/");
  if (isAppLocale(first)) return { locale: first, rest: `/${rest.join("/")}` };
  return { locale: null, rest: pathname };
}

export async function proxy(request: NextRequest) {
  // Amharic is the default. Only an explicit choice (the NEXT_LOCALE cookie) switches
  // language, so ignore the browser's Accept-Language (see docs/DECISIONS.md).
  const intlHeaders = new Headers(request.headers);
  intlHeaders.delete("accept-language");
  const response = intl(new NextRequest(request.url, { headers: intlHeaders }));

  // A redirect from the intl middleware (e.g. "/" → "/am") needs no session work.
  if (response.headers.has("location")) return response;

  const { userId } = await refreshSession(request, response);
  const { locale, rest } = splitLocale(request.nextUrl.pathname);
  const activeLocale = locale ?? routing.defaultLocale;

  if (!userId && matches(rest, PROTECTED_PREFIXES)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${activeLocale}/login`;
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
    return withCookies(NextResponse.redirect(url), response);
  }

  if (userId && matches(rest, GUEST_ONLY_PREFIXES)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${activeLocale}/dashboard`;
    url.search = "";
    return withCookies(NextResponse.redirect(url), response);
  }

  // Session cookies may have been refreshed; never let a CDN cache that response.
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

/** Carry refreshed auth cookies over to a redirect response. */
function withCookies(target: NextResponse, source: NextResponse): NextResponse {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie);
  }
  target.headers.set("Cache-Control", "private, no-store");
  return target;
}

export const config = {
  // Everything except API routes, the auth callback, Next internals and static files.
  matcher: ["/((?!api|auth|_next|_vercel|.*\\..*).*)"],
};
