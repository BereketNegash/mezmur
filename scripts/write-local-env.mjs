#!/usr/bin/env node
/**
 * Writes .env.local from the running local Supabase stack. Cross-platform (Windows,
 * macOS, Linux). Run it with `pnpm env:local` after `pnpm db:start`.
 * The local keys are the Supabase CLI's well-known development defaults, not secrets.
 */
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";

let output;
try {
  // `pnpm env:local` puts node_modules/.bin on PATH, so the project's CLI is used.
  output = execSync("supabase status -o env", {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
} catch {
  console.error(
    "Could not read the local Supabase keys. Is Docker running, and did `pnpm db:start` finish?",
  );
  process.exit(1);
}

const values = {};
for (const line of output.split(/\r?\n/)) {
  const match = line.match(/^([A-Z_]+)="?([^"]*)"?$/);
  if (match) values[match[1]] = match[2];
}

const { API_URL, PUBLISHABLE_KEY, SECRET_KEY, MAILPIT_URL } = values;
if (!API_URL || !PUBLISHABLE_KEY || !SECRET_KEY) {
  console.error("`supabase status` didn't print the expected keys. Try `pnpm db:start` again.");
  process.exit(1);
}

const env = [
  "NEXT_PUBLIC_SITE_URL=http://localhost:3000",
  `NEXT_PUBLIC_SUPABASE_URL=${API_URL}`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${PUBLISHABLE_KEY}`,
  `SUPABASE_SECRET_KEY=${SECRET_KEY}`,
  `MAILPIT_URL=${MAILPIT_URL || "http://127.0.0.1:54324"}`,
  "",
].join("\n");

writeFileSync(".env.local", env);
console.log(`Wrote .env.local for ${API_URL}`);
