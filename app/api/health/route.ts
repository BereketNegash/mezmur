import { createClient } from "@supabase/supabase-js";

import { isSupabaseConfigured, publicEnv } from "@/lib/env/public";

const headers = { "Cache-Control": "no-store" };

/**
 * `GET /api/health` — is the site up and can it reach the database?
 *
 * Vercel calls this once a day (vercel.json → crons). Besides being a status check, that
 * keeps the database awake: Supabase's free plan pauses a project after 7 days without
 * activity, which would take the live site down for churches during a quiet week.
 * Uses only the public key and reads one public song id; returns no data.
 */
export async function GET() {
  if (!isSupabaseConfigured()) {
    return Response.json({ ok: false, database: "not configured" }, { status: 503, headers });
  }
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } = publicEnv();
  const db = createClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await db.from("songs").select("id").limit(1);
  return error
    ? Response.json({ ok: false, database: "unreachable" }, { status: 503, headers })
    : Response.json({ ok: true, database: "ok" }, { headers });
}
