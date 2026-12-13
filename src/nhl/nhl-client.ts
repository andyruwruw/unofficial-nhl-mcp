// Local Imports
import {
  NhlInvalidResponseError,
  NhlUnavailableError,
  NhlNotFoundError,
  NhlRequestError,
} from './nhl-errors';
import { RequestCoalescer } from '../cache/request-coalescer';
import { CacheStore } from '../cache/cache-store';
import { Semaphore } from './semaphore';

// Types
import type { AppLogger } from '../logger';
import type { Ttl } from './cache-policy';

/**
 * Where a response came from.
 */
export type CacheStatus = 'hit' | 'miss' | 'stale';

/**
 * A request for one NHL URL.
 */
export interface NhlRequest {
  /**
   * Absolute URL to fetch.
   */
  url: string;

  /**
   * How long the response stays fresh.
   */
  ttl: Ttl;

  /**
   * Decides from the body whether the response will never change, so it can be cached forever and persisted.
   */
  immutable?: (body: unknown) => boolean;

  /**
   * How to read the body: parsed JSON (default) or raw text, e.g. for CSV.
   */
  format?: 'json' | 'text';
}

/**
 * A parsed NHL response plus where it came from.
 */
export interface NhlResponse<T> {
  /**
   * Parsed JSON body.
   */
  data: T;

  /**
   * Epoch milliseconds when the body was fetched from the NHL.
   */
  fetchedAt: number;

  /**
   * True when a refresh failed and an expired cached body was served instead.
   */
  stale: boolean;

  /**
   * Whether the body came from the cache, the network, or an expired cache entry.
   */
  cache: CacheStatus;
}

/**
 * Dependencies and tuning for `NhlClient`.
 */
export interface NhlClientOptions {
  /**
   * Cache backend for responses.
   */
  cache: CacheStore;

  /**
   * Logger for upstream calls.
   */
  logger: AppLogger;

  /**
   * User-Agent header sent with every request.
   */
  userAgent: string;

  /**
   * Fetch implementation; tests pass a fake.
   */
  fetch?: typeof fetch;

  /**
   * Per-attempt timeout in milliseconds.
   */
  timeoutMs?: number;

  /**
   * Retries after the first attempt for network errors, 429 and 5xx.
   */
  maxRetries?: number;

  /**
   * Base backoff in milliseconds before jitter and doubling.
   */
  retryBaseMs?: number;

  /**
   * Maximum concurrent upstream requests.
   */
  concurrency?: number;

  /**
   * Clock; tests pass a fake.
   */
  now?: () => number;

  /**
   * Delay function; tests pass one that resolves immediately.
   */
  sleep?: (ms: number) => Promise<void>;

  /**
   * Random number source in [0, 1) for jitter.
   */
  random?: () => number;
}

/**
 * Failure worth another attempt: network errors, timeouts, 429 and 5xx.
 */
class RetryableFailure extends Error {
  /**
   * Creates a retryable failure.
   *
   * @param {string} reason Short description used in logs and the final error.
   * @param {number} [retryAfterMs = 0] Server-requested delay before retrying, if any.
   */
  constructor(
    readonly reason: string,
    readonly retryAfterMs: number = 0,
  ) {
    super(reason);
  }
}

/**
 * The only class that talks to the network. Adds caching, stale-if-error, request coalescing, retries, timeouts and a concurrency limit to every NHL request.
 */
export class NhlClient {
  /**
   * Longest server-requested retry delay we honor.
   */
  private static readonly MAX_RETRY_AFTER_MS = 5000;

  /**
   * Cache backend.
   */
  private readonly cache: CacheStore;

  /**
   * Logger for upstream calls.
   */
  private readonly logger: AppLogger;

  /**
   * User-Agent header value.
   */
  private readonly userAgent: string;

  /**
   * Fetch implementation.
   */
  private readonly fetcher: typeof fetch;

  /**
   * Per-attempt timeout in milliseconds.
   */
  private readonly timeoutMs: number;

  /**
   * Retries after the first attempt.
   */
  private readonly maxRetries: number;

  /**
   * Base backoff in milliseconds.
   */
  private readonly retryBaseMs: number;

  /**
   * Clock.
   */
  private readonly now: () => number;

  /**
   * Delay function.
   */
  private readonly sleep: (ms: number) => Promise<void>;

  /**
   * Random number source for jitter.
   */
  private readonly random: () => number;

  /**
   * Limits concurrent upstream requests.
   */
  private readonly semaphore: Semaphore;

  /**
   * Shares in-flight requests for the same URL.
   */
  private readonly coalescer = new RequestCoalescer();

  /**
   * Creates a client.
   *
   * @param {NhlClientOptions} options Dependencies and tuning.
   */
  constructor(options: NhlClientOptions) {
    this.cache = options.cache;
    this.logger = options.logger;
    this.userAgent = options.userAgent;
    this.fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = options.timeoutMs ?? 10000;
    this.maxRetries = options.maxRetries ?? 2;
    this.retryBaseMs = options.retryBaseMs ?? 300;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms: number): Promise<void> => (new Promise((resolve: () => void): void => {
      setTimeout(
        resolve,
        ms,
      );
    })));
    this.random = options.random ?? Math.random;
    this.semaphore = new Semaphore(options.concurrency ?? 4);
  }

  /**
   * Fetches a URL as JSON, serving from cache when fresh and falling back to stale cache when the NHL fails.
   *
   * @param {NhlRequest} request URL and TTL.
   * @returns {Promise<NhlResponse<unknown>>} The parsed body and its provenance.
   */
  async get(request: NhlRequest): Promise<NhlResponse<unknown>> {
    const cached = await this.cache.get<unknown>(request.url);
    if (cached && CacheStore.isFresh(
      cached,
      this.now(),
    )) {
      this.logger.debug(
        {
          url: request.url,
          cache: 'hit',
        },
        'nhl request',
      );

      return {
        data: cached.value,
        fetchedAt: cached.fetchedAt,
        stale: false,
        cache: 'hit',
      };
    }

    try {
      return await this.coalescer.run(
        request.url,
        (): Promise<NhlResponse<unknown>> => (this.refresh(request)),
      );
    } catch (error) {
      if (cached && !(error instanceof NhlNotFoundError)) {
        this.logger.warn(
          {
            url: request.url,
            cache: 'stale',
            err: error,
          },
          'nhl request failed, serving stale cache',
        );

        return {
          data: cached.value,
          fetchedAt: cached.fetchedAt,
          stale: true,
          cache: 'stale',
        };
      }

      throw error;
    }
  }

  /**
   * Fetches from the network and stores the result in the cache.
   *
   * @param {NhlRequest} request URL and TTL.
   * @returns {Promise<NhlResponse<unknown>>} The fresh body.
   */
  private async refresh(request: NhlRequest): Promise<NhlResponse<unknown>> {
    const data = await this.fetchWithRetry(
      request.url,
      request.format,
    );
    const fetchedAt = this.now();
    const ttl = typeof request.ttl === 'function' ? request.ttl(data) : request.ttl;

    await this.cache.set(
      request.url,
      {
        value: data,
        fetchedAt,
        expiresAt: fetchedAt + ttl,
        immutable: request.immutable?.(data) === true,
      },
    );

    return {
      data,
      fetchedAt,
      stale: false,
      cache: 'miss',
    };
  }

  /**
   * Fetches with jittered exponential backoff on retryable failures.
   *
   * @param {string} url URL to fetch.
   * @param {'json' | 'text'} [format = 'json'] How to read the body.
   * @returns {Promise<unknown>} The parsed body.
   */
  private async fetchWithRetry(
    url: string,
    format: 'json' | 'text' = 'json',
  ): Promise<unknown> {
    let lastReason = 'unknown error';
    let retryAfterMs = 0;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (attempt > 0) {
        await this.sleep(Math.max(
          this.backoff(attempt),
          Math.min(
            retryAfterMs,
            NhlClient.MAX_RETRY_AFTER_MS,
          ),
        ));
      }

      try {
        return await this.semaphore.run((): Promise<unknown> => (this.fetchOnce(
          url,
          format,
        )));
      } catch (error) {
        if (!(error instanceof RetryableFailure)) {
          throw error;
        }

        lastReason = error.reason;
        retryAfterMs = error.retryAfterMs;
      }
    }

    throw new NhlUnavailableError(
      url,
      lastReason,
    );
  }

  /**
   * Makes a single request and classifies the outcome.
   *
   * @param {string} url URL to fetch.
   * @param {'json' | 'text'} format How to read the body.
   * @returns {Promise<unknown>} The parsed body.
   */
  private async fetchOnce(
    url: string,
    format: 'json' | 'text',
  ): Promise<unknown> {
    const started = this.now();
    let response: Response;

    try {
      response = await this.fetcher(
        url,
        {
          headers: {
            'User-Agent': this.userAgent,
            'Accept': format === 'json' ? 'application/json' : '*/*',
          },
          signal: AbortSignal.timeout(this.timeoutMs),
        },
      );
    } catch (error) {
      const reason = error instanceof Error && error.name === 'TimeoutError' ? `timed out after ${this.timeoutMs} ms` : `network error: ${error instanceof Error ? error.message : String(error)}`;

      this.logger.warn(
        {
          url,
          latencyMs: this.now() - started,
          cache: 'miss',
          reason,
        },
        'nhl request failed',
      );
      throw new RetryableFailure(reason);
    }

    this.logger.info(
      {
        url,
        status: response.status,
        latencyMs: this.now() - started,
        cache: 'miss',
      },
      'nhl request',
    );

    if (response.status === 404) {
      throw new NhlNotFoundError(url);
    }

    if (response.status === 429 || response.status >= 500) {
      throw new RetryableFailure(
        `HTTP ${response.status}`,
        NhlClient.retryAfter(response.headers.get('Retry-After')),
      );
    }

    if (!response.ok) {
      throw new NhlRequestError(
        url,
        response.status,
      );
    }

    if (format === 'text') {
      return await response.text();
    }

    try {
      return await response.json();
    } catch {
      throw new NhlInvalidResponseError(
        url,
        'response was not valid JSON',
      );
    }
  }

  /**
   * Backoff before a retry: base doubled per attempt, scaled by jitter in [0.5, 1.5).
   *
   * @param {number} attempt Retry number, starting at 1.
   * @returns {number} Delay in milliseconds.
   */
  private backoff(attempt: number): number {
    return Math.round(this.retryBaseMs * (2 ** (attempt - 1)) * (0.5 + this.random()));
  }

  /**
   * Parses a `Retry-After` header given in seconds.
   *
   * @param {string | null} header Header value.
   * @returns {number} Delay in milliseconds, or 0 when absent or not a number.
   */
  private static retryAfter(header: string | null): number {
    const seconds = Number(header);

    return header && Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
  }
}
