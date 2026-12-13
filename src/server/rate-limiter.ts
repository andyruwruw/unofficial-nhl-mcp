/**
 * Result of asking for a token.
 */
export interface RateDecision {
  /**
   * Whether the request may proceed.
   */
  allowed: boolean;

  /**
   * Seconds until a token is available, when not allowed.
   */
  retryAfterSeconds: number;
}

/**
 * A client's bucket.
 */
interface Bucket {
  /**
   * Tokens available.
   */
  tokens: number;

  /**
   * Epoch milliseconds of the last refill.
   */
  updatedAt: number;
}

/**
 * In-memory token bucket per client key. Each key may burst up to the per-minute limit and refills continuously.
 */
export class RateLimiter {
  /**
   * Buckets idle longer than this are dropped during sweeps.
   */
  private static readonly IDLE_MS = 10 * 60 * 1000;

  /**
   * Bucket count that triggers a sweep of idle buckets.
   */
  private static readonly SWEEP_AT = 10_000;

  /**
   * Buckets by client key.
   */
  private readonly buckets = new Map<string, Bucket>();

  /**
   * Tokens added per millisecond.
   */
  private readonly refillPerMs: number;

  /**
   * Creates a limiter.
   *
   * @param {number} perMinute Requests each key may make per minute.
   * @param {() => number} [now = Date.now] Clock.
   */
  constructor(
    private readonly perMinute: number,
    private readonly now: () => number = Date.now,
  ) {
    this.refillPerMs = perMinute / 60_000;
  }

  /**
   * Takes a token for a key if one is available.
   *
   * @param {string} key Client identifier, usually an IP address.
   * @returns {RateDecision} Whether the request may proceed.
   */
  take(key: string): RateDecision {
    const now = this.now();
    const bucket = this.buckets.get(key) ?? {
      tokens: this.perMinute,
      updatedAt: now,
    };

    bucket.tokens = Math.min(
      this.perMinute,
      bucket.tokens + (now - bucket.updatedAt) * this.refillPerMs,
    );
    bucket.updatedAt = now;
    this.buckets.set(
      key,
      bucket,
    );

    if (this.buckets.size > RateLimiter.SWEEP_AT) {
      this.sweep(now);
    }

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;

      return {
        allowed: true,
        retryAfterSeconds: 0,
      };
    }

    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((1 - bucket.tokens) / this.refillPerMs / 1000),
    };
  }

  /**
   * Number of tracked keys.
   *
   * @returns {number} Bucket count.
   */
  get size(): number {
    return this.buckets.size;
  }

  /**
   * Drops buckets that have been idle for a while.
   *
   * @param {number} now Current epoch milliseconds.
   */
  private sweep(now: number): void {
    for (const [
      key,
      bucket,
    ] of this.buckets) {
      if (now - bucket.updatedAt > RateLimiter.IDLE_MS) {
        this.buckets.delete(key);
      }
    }
  }
}
