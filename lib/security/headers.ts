/**
 * Baseline security headers applied to every response (see next.config.ts).
 *
 * The CSP uses 'unsafe-inline' for scripts because Next.js hydration emits inline
 * scripts and nonces force fully dynamic rendering. Nonce/SRI hardening is an M7 task
 * (docs/PROGRESS.md, concern #10).
 */
export function supabaseOrigins(url = process.env.NEXT_PUBLIC_SUPABASE_URL): string[] {
  if (!url) return [];
  try {
    const { origin, host, protocol } = new URL(url);
    const wsProtocol = protocol === "https:" ? "wss:" : "ws:";
    return [origin, `${wsProtocol}//${host}`];
  } catch {
    return [];
  }
}

export function contentSecurityPolicy(
  isDev = process.env.NODE_ENV !== "production",
  siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "",
): string {
  const supabase = supabaseOrigins();
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:", ...supabase.slice(0, 1)],
    "media-src": ["'self'", "blob:", ...supabase.slice(0, 1)],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...supabase],
    "worker-src": ["'self'", "blob:"],
    "frame-ancestors": ["'none'"],
    "form-action": ["'self'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
  };
  const policy = Object.entries(directives)
    .map(([key, values]) => `${key} ${values.join(" ")}`)
    .join("; ");
  // Only upgrade when the site itself is served over HTTPS (a local production build talks
  // to a plain-http local Supabase).
  return !isDev && siteUrl.startsWith("https://") ? `${policy}; upgrade-insecure-requests` : policy;
}

export function securityHeaders(): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy() },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // window-management is needed later by the studio to place the display window (M2).
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), window-management=(self)",
    },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}
