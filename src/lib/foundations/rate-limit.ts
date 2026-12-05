import { systemClock, type Clock } from "./clock";

interface WindowBucket {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, WindowBucket>();
  private readonly maxAttempts: number;
  private readonly windowMs: number;
  private readonly clock: Clock;

  constructor(options: { maxAttempts: number; windowMs: number; clock?: Clock }) {
    this.maxAttempts = options.maxAttempts;
    this.windowMs = options.windowMs;
    this.clock = options.clock ?? systemClock;
  }

  checkAndConsume(key: string): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const nowMs = this.clock.now().getTime();
    const cutoff = nowMs - this.windowMs;
    const existing = this.buckets.get(key);
    const active = existing ? existing.timestamps.filter((ts) => ts > cutoff) : [];

    if (active.length >= this.maxAttempts) {
      const oldest = active[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.buckets.set(key, { timestamps: active });
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    active.push(nowMs);
    this.buckets.set(key, { timestamps: active });
    return {
      allowed: true,
      remaining: Math.max(0, this.maxAttempts - active.length),
      retryAfterSeconds: 0,
    };
  }

  reset(key?: string): void {
    if (key === undefined) {
      this.buckets.clear();
    } else {
      this.buckets.delete(key);
    }
  }
}

export const loginRateLimiter = new SlidingWindowRateLimiter({
  maxAttempts: 5,
  windowMs: 15 * 60 * 1000,
});

export const exportRateLimiter = new SlidingWindowRateLimiter({
  maxAttempts: 30,
  windowMs: 60 * 1000,
});

export function extractClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp && realIp.length > 0 ? realIp : "local";
}
