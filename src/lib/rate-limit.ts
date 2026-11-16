/**
 * Lightweight, bounded in-memory sliding-window rate limiter & Cloudflare-aware IP helper.
 * Protects single-instance Node/Docker deployments from brute-force CPU starvation and DB write floods.
 */

interface Bucket {
  count: number
  resetAt: number
}

const MAX_BUCKETS = 10_000
const store = new Map<string, Bucket>()

function pruneExpired(now: number) {
  if (store.size < MAX_BUCKETS) return
  for (const [key, bucket] of store) {
    if (bucket.resetAt <= now) {
      store.delete(key)
    }
  }
  // Hard cap eviction (FIFO) if still full under distributed flood
  if (store.size >= MAX_BUCKETS) {
    let removed = 0
    for (const key of store.keys()) {
      store.delete(key)
      if (++removed >= 2000) break
    }
  }
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now()
  pruneExpired(now)

  const existing = store.get(key)
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: limit - 1, retryAfterSec: 0 }
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    }
  }

  existing.count += 1
  return {
    allowed: true,
    remaining: limit - existing.count,
    retryAfterSec: 0,
  }
}

export function resetRateLimit(key: string) {
  store.delete(key)
}

export function extractClientIp(headers: Headers): string {
  const cfIp = headers.get("cf-connecting-ip")
  if (cfIp) return cfIp.trim().slice(0, 64)

  const realIp = headers.get("x-real-ip")
  if (realIp) return realIp.trim().slice(0, 64)

  const forwarded = headers.get("x-forwarded-for")
  if (forwarded) return forwarded.split(",")[0].trim().slice(0, 64)

  return "127.0.0.1"
}

export function clampStr(val: unknown, maxLen = 500, fallback = ""): string {
  if (typeof val !== "string") return fallback
  return val.trim().slice(0, maxLen)
}
