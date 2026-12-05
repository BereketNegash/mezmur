/**
 * `pnpm test:live` — a read-only check of the LIVE site after a release: a visitor finds a
 * public song and presents it, and pages that need an account ask for sign-in.
 * Creates no accounts and saves nothing. LIVE_URL picks the site (default mezmur23.com).
 */
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "guest.spec.ts",
  grep: /find a public song and present it|ask you to sign in/,
  retries: 1,
  reporter: "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.LIVE_URL ?? "https://mezmur23.com",
    locale: "en-US",
    trace: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
