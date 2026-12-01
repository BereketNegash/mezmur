import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

export interface RateLimiter {
  hit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>;
}

/** Postgres-backed fixed-window limiter (public.rate_limit_hit, server credentials only). */
export class PostgresRateLimiter implements RateLimiter {
  async hit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const { data, error } = await createAdminClient().rpc("rate_limit_hit", {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    const row = data?.[0];
    if (error || !row) {
      // Fail open: a limiter outage must not lock every user out. Supabase Auth still
      // applies its own limits. Logged so it gets noticed.
      console.error("rate limiter unavailable", error?.message);
      return {
        allowed: true,
        remaining: limit,
        resetAt: new Date(Date.now() + windowSeconds * 1000),
      };
    }
    return { allowed: row.allowed, remaining: row.remaining, resetAt: new Date(row.reset_at) };
  }
}

let limiter: RateLimiter = new PostgresRateLimiter();

export function rateLimiter(): RateLimiter {
  return limiter;
}

/** Test hook. */
export function setRateLimiter(next: RateLimiter): void {
  limiter = next;
}

/**
 * Named policies so limits live in one place. Per-account limits stop password guessing;
 * per-IP limits are deliberately generous because many users share one address (carrier-grade
 * NAT on Ethiopian mobile networks, a whole congregation on church Wi-Fi on Sunday morning).
 */
export const RATE_LIMITS = {
  signUpPerIp: { limit: 30, windowSeconds: 60 * 60 },
  signInPerIp: { limit: 120, windowSeconds: 5 * 60 },
  signInPerEmail: { limit: 10, windowSeconds: 5 * 60 },
  emailPerAddress: { limit: 5, windowSeconds: 60 * 60 },
  emailPerIp: { limit: 60, windowSeconds: 60 * 60 },
  invitesPerUser: { limit: 30, windowSeconds: 60 * 60 },
  churchesPerUser: { limit: 5, windowSeconds: 24 * 60 * 60 },
  /** Bulk import: batches of up to 25 songs (≈ 7,500 songs an hour). */
  importBatchesPerUser: { limit: 300, windowSeconds: 60 * 60 },
  uploadsPerUser: { limit: 60, windowSeconds: 60 * 60 },
  /** Guests searching and presenting public songs (typing searches as you go). */
  guestStudioPerIp: { limit: 600, windowSeconds: 10 * 60 },
} as const;

export type RateLimitPolicy = keyof typeof RATE_LIMITS;

/** Returns true when every listed (policy, subject) pair is still within its limit. */
export async function checkRateLimits(
  checks: { policy: RateLimitPolicy; subject: string }[],
): Promise<boolean> {
  const results = await Promise.all(
    checks.map(({ policy, subject }) => {
      const { limit, windowSeconds } = RATE_LIMITS[policy];
      return rateLimiter().hit(`${policy}:${subject.toLowerCase()}`, limit, windowSeconds);
    }),
  );
  return results.every((r) => r.allowed);
}
