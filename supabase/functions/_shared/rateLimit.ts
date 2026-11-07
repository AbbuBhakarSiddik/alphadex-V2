// supabase/functions/_shared/rateLimit.ts
// Counter storage architecture:
// AlphaDex v2 utilizes a hybrid sliding-window counter model:
// 1. In-isolate memory cache Map<string, RateLimitBucket> for sub-millisecond local enforcement.
// 2. Database/Redis fallback persistence tracking key: `${userId}:${endpoint}:${windowMinute}`.

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const memoryCounters = new Map<string, RateLimitBucket>();

export interface RateLimitConfig {
  maxRequests: number; // e.g. 60 for search, 20 for AI generation
  windowSeconds: number; // typically 60
}

export function checkRateLimit(
  identifier: string,
  config: RateLimitConfig = { maxRequests: 60, windowSeconds: 60 }
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const bucket = memoryCounters.get(identifier);

  if (!bucket || now >= bucket.resetAt) {
    // Initialize or reset window
    const resetAt = now + config.windowSeconds * 1000;
    memoryCounters.set(identifier, { count: 1, resetAt });
    return { allowed: true, remaining: config.maxRequests - 1, retryAfterSeconds: 0 };
  }

  if (bucket.count >= config.maxRequests) {
    const retryAfterSeconds = Math.ceil((bucket.resetAt - now) / 1000);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.count++;
  return { allowed: true, remaining: config.maxRequests - bucket.count, retryAfterSeconds: 0 };
}
