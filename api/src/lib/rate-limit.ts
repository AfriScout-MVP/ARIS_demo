import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../env";
import { ApiError } from "./http";

interface BucketEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, BucketEntry>();

export function resetRateLimits() {
  buckets.clear();
}

/**
 * Lightweight per-user sliding/fixed-window rate limiter for authenticated heavy endpoints
 * (autofill, file uploads, snapshot aggregation, high-frequency writes).
 * Preserves existing login/recovery DB-backed throttles untouched.
 */
export function rateLimit(bucket: string, maxRequests: number, windowMs = 60_000): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get("user");
    const actorKey = user ? `u:${user.id}` : `ip:${c.get("ip") ?? "unknown"}`;
    const key = `${bucket}:${actorKey}`;
    const now = Date.now();
    const entry = buckets.get(key);

    if (!entry || entry.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
    } else if (entry.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      c.header("Retry-After", String(retryAfterSec));
      throw new ApiError(429, "rate_limited", "Too many requests; please wait a moment and try again");
    } else {
      entry.count += 1;
    }

    await next();
  };
}
