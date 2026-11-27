import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Integration tests run against the local Supabase stack (`pnpm db:start`).
// Values come from .env.local (dev) or the CI environment.
const envFile = resolve(process.cwd(), ".env.local");
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

for (const key of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
]) {
  if (!process.env[key]) {
    throw new Error(
      `${key} is missing. Start the local stack with \`pnpm db:start\` and copy the keys into .env.local.`,
    );
  }
}
