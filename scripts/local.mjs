#!/usr/bin/env node
/**
 * `pnpm local` — run Mezmur on this computer with one command (Windows, macOS, Linux):
 *   1. checks that Docker is running,
 *   2. starts the local Supabase stack (database, sign-in, storage, test inbox),
 *   3. writes .env.local,
 *   4. applies any new database changes WITHOUT erasing data (unlike `pnpm db:reset`),
 *   5. builds the app and starts it at http://localhost:3000.
 *
 * Options: --dev (development server instead of a build), --no-start (prepare only).
 */
import { spawnSync } from "node:child_process";

const args = new Set(process.argv.slice(2));
const dev = args.has("--dev");

function run(label, command, commandArgs, { quiet = false } = {}) {
  console.log(`\n▶ ${label}`);
  const result = spawnSync(command, commandArgs, {
    stdio: quiet ? "ignore" : "inherit",
    shell: process.platform === "win32",
  });
  return result.status === 0;
}

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

if (!run("Checking Docker", "docker", ["info"], { quiet: true }))
  fail(
    "Docker isn't running. Open Docker Desktop, wait until it says the engine is running, then run `pnpm local` again.",
  );

// Right after Docker starts, the database can take a while to accept connections: retry.
let started = false;
for (let attempt = 1; attempt <= 4 && !started; attempt++) {
  if (attempt > 1) {
    console.log("  The database is still waking up — trying again in 15 seconds…");
    await new Promise((resolve) => setTimeout(resolve, 15_000));
  }
  started = run(
    attempt === 1
      ? "Starting the local database (first time takes a few minutes)"
      : "Starting the local database again",
    "pnpm",
    ["db:start"],
  );
}
if (!started)
  fail(
    "The local database didn't start. If it says a port is in use, run `pnpm db:stop` and try again.",
  );

if (!run("Writing .env.local", "pnpm", ["env:local"])) fail("Couldn't write .env.local.");

if (
  !run("Applying new database changes (your data is kept)", "pnpm", [
    "exec",
    "supabase",
    "migration",
    "up",
  ])
)
  fail(
    "The database changes couldn't be applied. If this database came from a much older version, `pnpm db:reset` rebuilds it (this erases local data).",
  );

if (!run("Adding the singer and album list", "pnpm", ["catalog:import"]))
  fail("The singer and album list couldn't be added — see the messages above.");

if (!dev && !run("Building the app (about a minute)", "pnpm", ["build"]))
  fail("The build failed — see the messages above.");

console.log(`
✔ Ready.
  Mezmur:          http://localhost:3000
  Test email inbox: http://127.0.0.1:54324  (sign-up confirmation emails arrive here)
  Stop with Ctrl+C. The database keeps running in Docker; \`pnpm db:stop\` stops it.
`);

if (args.has("--no-start")) process.exit(0);
run(dev ? "Starting (development mode)" : "Starting", "pnpm", [dev ? "dev" : "start"]);
