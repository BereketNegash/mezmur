import { describe, expect, it } from "vitest";

import { contentSecurityPolicy, securityHeaders, supabaseOrigins } from "@/lib/security/headers";

describe("security headers", () => {
  it("sets the baseline headers", () => {
    const keys = securityHeaders().map((h) => h.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "Content-Security-Policy",
        "X-Content-Type-Options",
        "X-Frame-Options",
        "Referrer-Policy",
        "Permissions-Policy",
        "Strict-Transport-Security",
      ]),
    );
  });

  it("forbids framing and plugins, and only eval in development", () => {
    const prod = contentSecurityPolicy(false, "https://mezmur.example");
    expect(prod).toContain("frame-ancestors 'none'");
    expect(prod).toContain("object-src 'none'");
    expect(prod).not.toContain("unsafe-eval");
    expect(prod).toContain("upgrade-insecure-requests");
    expect(contentSecurityPolicy(true)).toContain("unsafe-eval");
  });

  it("doesn't force HTTPS when the site itself is served over plain HTTP (local builds)", () => {
    expect(contentSecurityPolicy(false, "http://localhost:3000")).not.toContain(
      "upgrade-insecure-requests",
    );
  });

  it("allows the Supabase origin for API and realtime connections", () => {
    expect(supabaseOrigins("https://abc.supabase.co")).toEqual([
      "https://abc.supabase.co",
      "wss://abc.supabase.co",
    ]);
    expect(supabaseOrigins("http://127.0.0.1:54321")).toEqual([
      "http://127.0.0.1:54321",
      "ws://127.0.0.1:54321",
    ]);
    expect(supabaseOrigins("not a url")).toEqual([]);
  });
});
