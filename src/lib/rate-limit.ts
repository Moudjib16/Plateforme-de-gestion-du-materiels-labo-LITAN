import { NextResponse } from "next/server";

export type LimitResult = { ok: boolean; remaining: number; retryAfter: number };

type Bucket = { count: number; resetAt: number };

// ponytail: compteur en mémoire, donc par processus. Suffisant pour un seul
// conteneur intranet ; passer sur Redis si on multiplie les instances.
const buckets = new Map<string, Bucket>();
const MAX_KEYS = 10_000;

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): LimitResult {
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    if (buckets.size >= MAX_KEYS) purge(now);
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfter: 0 };
  }

  if (bucket.count >= limit) {
    return { ok: false, remaining: 0, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }

  bucket.count += 1;
  return { ok: true, remaining: limit - bucket.count, retryAfter: 0 };
}

export function resetRateLimit(key?: string) {
  if (key) buckets.delete(key);
  else buckets.clear();
}

export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return headers.get("x-real-ip") ?? "unknown";
}

export function tooManyRequests(retryAfter: number) {
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message: "Trop de tentatives. Réessayez plus tard." } },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

function purge(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  // Toujours plein : on vide les plus anciens pour ne pas grossir sans fin.
  if (buckets.size >= MAX_KEYS) {
    for (const key of buckets.keys()) {
      buckets.delete(key);
      if (buckets.size < MAX_KEYS / 2) break;
    }
  }
}
