/**
 * Small in-memory fixed-window rate limiter for API routes.
 *
 * State lives in module scope, so on Vercel serverless each warm instance has
 * its own counters (best-effort limiting, not a global quota). No timers and
 * no external dependencies: expired buckets are pruned lazily on each call.
 */

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  ok: boolean;
  limit: number;
  /** Remaining hits in the current window; never negative. */
  remaining: number;
  /** Whole seconds until the window resets; 0 when `ok` is true. */
  retryAfterSec: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const MAX_ENTRIES = 5000;
const buckets = new Map<string, Bucket>();

/** Removes every bucket whose window has already reset at `now`. */
function pruneExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

function toFiniteInt(value: number, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.floor(value)
    : fallback;
}

/**
 * Counts one hit for `key` in its current window. The first hit opens a new
 * window. Never throws.
 */
export function checkRateLimit(
  key: string,
  opts: RateLimitOptions,
  now?: number,
): RateLimitResult {
  const limit = Math.max(0, toFiniteInt(opts?.limit, 0));
  const windowMs = Math.max(1, toFiniteInt(opts?.windowMs, 60_000));
  const t = typeof now === "number" && Number.isFinite(now) ? now : Date.now();
  const safeKey = typeof key === "string" && key.length > 0 ? key : "unknown";

  try {
    pruneExpired(t);
    if (buckets.size > MAX_ENTRIES) pruneExpired(t);

    let bucket = buckets.get(safeKey);
    if (!bucket || bucket.resetAt <= t) {
      bucket = { count: 0, resetAt: t + windowMs };
      buckets.set(safeKey, bucket);
    }
    bucket.count += 1;

    const ok = bucket.count <= limit;
    const remaining = Math.max(0, limit - bucket.count);
    const retryAfterSec = ok
      ? 0
      : Math.max(1, Math.ceil((bucket.resetAt - t) / 1000));

    return { ok, limit, remaining, retryAfterSec };
  } catch {
    // Never throw: if anything unexpected happens, fail open.
    return { ok: true, limit, remaining: Math.max(0, limit - 1), retryAfterSec: 0 };
  }
}

/**
 * Best-effort client IP from request headers: first entry of x-forwarded-for,
 * else x-real-ip, else "local". Never throws.
 */
export function clientIp(headers: Headers): string {
  try {
    const forwarded = headers?.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return first;
    }
    const realIp = headers?.get("x-real-ip")?.trim();
    if (realIp) return realIp;
  } catch {
    // Fall through to the local sentinel.
  }
  return "local";
}

/** True when RATE_LIMIT_DISABLED === "1" (escape hatch for local testing). */
export function rateLimitDisabled(): boolean {
  try {
    return process.env.RATE_LIMIT_DISABLED === "1";
  } catch {
    return false;
  }
}

/** 10 races per 10 minutes per IP. */
export const RACE_LIMIT: RateLimitOptions = { limit: 10, windowMs: 10 * 60_000 };

/** 240 sandbox previews / flake checks / duels per minute per IP. */
export const VERIFY_LIMIT: RateLimitOptions = { limit: 240, windowMs: 60_000 };

/**
 * Standard rate-limit headers: X-RateLimit-Limit, X-RateLimit-Remaining, and
 * Retry-After when the request is blocked.
 */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(Math.max(0, result.remaining)),
  };
  if (!result.ok) {
    headers["Retry-After"] = String(Math.max(1, result.retryAfterSec));
  }
  return headers;
}
