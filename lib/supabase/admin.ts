import "server-only";

import { createClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env/public";
import { serverEnv } from "@/lib/env/server";

import type { Database } from "./database.types";

/**
 * Service-role client. Bypasses RLS — use it only for trusted server-side operations
 * (rate limiting, webhooks, moderation) after checking authorization in code.
 * ESLint blocks importing this from client components.
 */
export function createAdminClient() {
  return createClient<Database>(
    publicEnv().NEXT_PUBLIC_SUPABASE_URL,
    serverEnv().SUPABASE_SECRET_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}
