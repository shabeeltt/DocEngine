// simple in-memory fixed window rate limiter.
// note: memory is per server instance, so on serverless hosts this is best-effort only.

const WINDOW_MS = 60_000;

const hits = new Map<string, { count: number; resetAt: number }>();

// returns true if the caller is still under `limit` requests for the current minute
export function checkRateLimit(callerId: string, limit: number): boolean {
  const now = Date.now();
  const entry = hits.get(callerId);

  if (!entry || now > entry.resetAt) {
    // drop expired entries now and then so the map does not grow forever
    if (hits.size > 10_000) {
      for (const [id, e] of hits) {
        if (now > e.resetAt) hits.delete(id);
      }
    }
    hits.set(callerId, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }

  if (entry.count >= limit) {
    return false;
  }

  entry.count++;
  return true;
}
