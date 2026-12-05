#!/usr/bin/env node
/**
 * `pnpm db:deploy` — apply new database changes (supabase/migrations) to the LIVE Supabase
 * project through Supabase's Management API (HTTPS only; no database password needed).
 *
 *   SUPABASE_ACCESS_TOKEN=<personal access token> SUPABASE_PROJECT_REF=<ref> pnpm db:deploy
 *
 * - Each migration runs in one transaction together with its bookkeeping row, so a failure
 *   changes nothing. Applied migrations are recorded in supabase_migrations.schema_migrations,
 *   the same table `supabase db push` uses, so both tools agree on what's applied.
 * - Never resets or drops anything itself; a migration that destroys data still needs the
 *   owner's approval before it's written (docs/SPEC.md).
 *
 * Options: --dry-run (list what would be applied), --seed (also load supabase/seed.sql, the
 * clearly-labelled demo songs; skipped if they're already there).
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const args = new Set(process.argv.slice(2));
const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF;
if (!token || !ref) {
  console.error(
    "Set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF first (see README → Going live).",
  );
  process.exit(1);
}
if (!/^[a-z0-9]{20}$/.test(ref)) {
  console.error(`"${ref}" doesn't look like a Supabase project ref (20 lowercase letters/digits).`);
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, "..");

async function query(sql) {
  const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.message ?? `HTTP ${response.status}`;
    throw Object.assign(new Error(message), { status: response.status });
  }
  return body;
}

/** Dollar-quotes text with a tag that doesn't occur in it. */
function literal(text) {
  let tag = "m";
  while (text.includes(`$${tag}$`)) tag += "m";
  return `$${tag}$${text}$${tag}$`;
}

await query(`
  create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (
    version text primary key, statements text[], name text
  );`);
const applied = new Set(
  (await query("select version from supabase_migrations.schema_migrations")).map((r) => r.version),
);

const dir = path.join(root, "supabase", "migrations");
const files = (await readdir(dir)).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
const pending = files.filter((f) => !applied.has(f.split("_")[0]));

console.log(
  `Live project ${ref}: ${files.length - pending.length} database changes already applied, ${pending.length} new.`,
);
for (const file of pending) {
  const version = file.split("_")[0];
  const name = file.slice(version.length + 1, -".sql".length);
  if (args.has("--dry-run")) {
    console.log(`  would apply ${file}`);
    continue;
  }
  const sql = await readFile(path.join(dir, file), "utf8");
  try {
    await query(
      `${sql}\n;\ninsert into supabase_migrations.schema_migrations (version, name, statements)
       values (${literal(version)}, ${literal(name)}, array[${literal(sql)}]);`,
    );
    console.log(`  ✔ ${file}`);
  } catch (error) {
    console.error(`  ✖ ${file}: ${error.message.trim()}\n  Nothing from this file was applied.`);
    process.exit(1);
  }
}

if (args.has("--seed") && !args.has("--dry-run")) {
  try {
    await query(await readFile(path.join(root, "supabase", "seed.sql"), "utf8"));
    console.log("  ✔ demo songs added (supabase/seed.sql)");
  } catch (error) {
    if (/23505|duplicate key/.test(error.message)) console.log("  · demo songs already there");
    else {
      console.error(`  ✖ seed.sql: ${error.message.trim()}`);
      process.exit(1);
    }
  }
}
