#!/usr/bin/env node
/**
 * `pnpm deploy:prod --confirm` — release the current code to the LIVE site (mezmur23.com).
 *
 * Only with the owner's go-ahead (docs/SPEC.md). Pushing to GitHub never changes the live
 * site; this command does. Order: new database changes first (`pnpm db:deploy`), then this.
 *
 * Vercel builds the uploaded code itself (region fra1, settings in the Vercel project).
 * Sign-in: VERCEL_TOKEN, or run `pnpm dlx vercel@66.5.0 login` once on this computer.
 */
import { spawnSync } from "node:child_process";

if (!process.argv.includes("--confirm")) {
  console.error(
    "This changes the live site for everyone. Run `pnpm deploy:prod --confirm` once the owner has approved the release.",
  );
  process.exit(1);
}

const env = {
  ...process.env,
  // The "mezmur" project on Vercel (not secret: they only name the project).
  VERCEL_ORG_ID: process.env.VERCEL_ORG_ID ?? "team_0hMCgo0Sw7kWFkx1NHovJEEJ",
  VERCEL_PROJECT_ID: process.env.VERCEL_PROJECT_ID ?? "prj_M17xVIlawpsmXakvGIScp6OwZxuQ",
  VERCEL_TELEMETRY_DISABLED: "1",
};
const token = process.env.VERCEL_TOKEN ? ["--token", process.env.VERCEL_TOKEN] : [];

const result = spawnSync("pnpm", ["dlx", "vercel@66.5.0", "deploy", "--prod", "--yes", ...token], {
  stdio: "inherit",
  env,
  shell: process.platform === "win32",
});
if (result.status !== 0) process.exit(result.status ?? 1);
console.log("\nReleased. Check it with `pnpm test:live` (reads only; creates nothing).");
