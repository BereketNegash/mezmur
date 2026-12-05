import "server-only";

import { createClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env/public";

import type { Database } from "./database.types";

/**
 * Anonymous Supabase client for public, cacheable server code (homepage, sitemap, health
 * check). It sends no cookies, so it only ever sees what a visitor without an account sees
 * (RLS), and pages using it can be rendered once and cached.
 */
export function createPublicClient() {
  const env = publicEnv();
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
