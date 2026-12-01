import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { isAppLocale, routing } from "@/i18n/routing";
import { isSupabaseConfigured } from "@/lib/env/public";
import { safeRedirectPath } from "@/lib/http/safe-redirect";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: readonly EmailOtpType[] = [
  "email",
  "signup",
  "recovery",
  "invite",
  "email_change",
];

/**
 * Landing point for links in auth emails.
 *  - `token_hash` + `type` (our email templates): works on any device/browser.
 *  - `code` (default hosted templates, PKCE): only works in the browser that started the flow.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const cookieLocale = request.cookies.get("NEXT_LOCALE")?.value;
  const locale = isAppLocale(cookieLocale) ? cookieLocale : routing.defaultLocale;

  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const fallback = type === "recovery" ? `/${locale}/reset-password` : `/${locale}/dashboard`;
  const next = safeRedirectPath(searchParams.get("next"), fallback);

  if (!isSupabaseConfigured()) {
    const target = request.nextUrl.clone();
    target.pathname = `/${locale}/login`;
    target.search = "";
    return NextResponse.redirect(target);
  }

  const supabase = await createClient();
  let ok = false;
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  const target = request.nextUrl.clone();
  target.search = "";
  if (ok) {
    const [rawPath, query] = next.split("?");
    let path = rawPath ?? "/";
    // Email templates link to locale-less paths ("/dashboard"); use the user's saved
    // language, since the link may be opened on a device without our cookie.
    if (!isAppLocale(path.split("/")[1])) {
      const { data: claims } = await supabase.auth.getClaims();
      const userId = claims?.claims?.sub;
      let preferred: string = locale;
      if (userId) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("preferred_locale")
          .eq("id", userId)
          .maybeSingle();
        if (isAppLocale(profile?.preferred_locale)) preferred = profile.preferred_locale;
      }
      path = `/${preferred}${path === "/" ? "" : path}`;
    }
    target.pathname = path;
    const params = new URLSearchParams(query);
    if (type !== "recovery") params.set("notice", "confirmed");
    target.search = params.toString();
  } else {
    target.pathname = `/${locale}/login`;
    target.search = "?error=linkInvalid";
  }
  const response = NextResponse.redirect(target);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
