// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import {
  NhlUnavailableError,
  NhlNotFoundError,
  NhlRequestError,
} from '../../../src/nhl/nhl-errors';
import { MemoryCacheStore } from '../../../src/cache/memory-cache-store';
import { NhlClient } from '../../../src/nhl/nhl-client';
import { Logger } from '../../../src/logger';

// Types
import type { NhlClientOptions } from '../../../src/nhl/nhl-client';

/**
 * A scripted reply: an HTTP status with a JSON body, or an error to throw.
 */
type Reply = { status: number, body?: unknown, headers?: Record<string, string> } | Error;

/**
 * A fake fetch that plays back replies in order and records every call.
 */
interface ScriptedFetch {
  /**
   * The fetch function to inject.
   */
  fetch: typeof fetch;

  /**
   * Every call made, in order.
   */
  calls: { url: string, init: RequestInit | undefined }[];
}

/**
 * Builds a fake fetch from a list of replies. The last reply repeats once the list runs out.
 *
 * @param {Reply[]} replies Replies in order.
 * @returns {ScriptedFetch} The fake and its call log.
 */
const scripted = (replies: Reply[]): ScriptedFetch => {
  const calls: ScriptedFetch['calls'] = [];

  /**
   * Plays the next reply.
   *
   * @param {string | URL | Request} input Requested URL.
   * @param {RequestInit} [init] Request options.
   * @returns {Promise<Response>} The scripted response.
   */
  const fake = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    calls.push({
      url: String(input),
      init,
    });

    const reply = replies[Math.min(
      calls.length - 1,
      replies.length - 1,
    )]!;
    if (reply instanceof Error) {
      throw reply;
    }

    return new Response(
      reply.body === undefined ? '<html>not json</html>' : JSON.stringify(reply.body),
      {
        status: reply.status,
        headers: reply.headers,
      },
    );
  };

  return {
    fetch: fake as typeof fetch,
    calls,
  };
};

/**
 * Builds a client with fast, deterministic defaults.
 *
 * @param {Partial<NhlClientOptions>} overrides Options to change.
 * @returns {{ client: NhlClient, cache: MemoryCacheStore, clock: { now: number }, sleeps: number[] }} The client and its test handles.
 */
const build = (overrides: Partial<NhlClientOptions>): { client: NhlClient, cache: MemoryCacheStore, clock: { now: number }, sleeps: number[] } => {
  const cache = new MemoryCacheStore(100);
  const clock = {
    now: 1_000_000,
  };
  const sleeps: number[] = [];
  const client = new NhlClient({
    cache,
    logger: Logger.silent(),
    userAgent: 'test-agent/1.0',
    now: (): number => (clock.now),
    sleep: async (ms: number): Promise<void> => {
      sleeps.push(ms);
    },
    random: (): number => (0.5),
    ...overrides,
  });

  return {
    client,
    cache,
    clock,
    sleeps,
  };
};

/**
 * Example URL used throughout.
 */
const URL_A = 'https://api-web.nhle.com/v1/score/2026-12-08';

describe(
  'NhlClient',
  (): void => {
    it(
      'sends the User-Agent and parses JSON',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 200,
            body: {
              ok: 1,
            },
          },
        ]);
        const { client } = build({
          fetch: fake.fetch,
        });

        const response = await client.get({
          url: URL_A,
          ttl: 1000,
        });

        expect(response).toMatchObject({
          data: {
            ok: 1,
          },
          stale: false,
          cache: 'miss',
        });
        expect(new Headers(fake.calls[0]!.init!.headers).get('User-Agent')).toBe('test-agent/1.0');
      },
    );

    it(
      'serves fresh entries from cache without fetching',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 200,
            body: 1,
          },
        ]);
        const { client } = build({
          fetch: fake.fetch,
        });

        await client.get({
          url: URL_A,
          ttl: 1000,
        });
        const second = await client.get({
          url: URL_A,
          ttl: 1000,
        });

        expect(second.cache).toBe('hit');
        expect(fake.calls).toHaveLength(1);
      },
    );

    it(
      'computes the TTL from the body when given a function',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 200,
            body: {
              gameState: 'OFF',
            },
          },
        ]);
        const {
          client,
          cache,
          clock,
        } = build({
          fetch: fake.fetch,
        });

        await client.get({
          url: URL_A,
          ttl: (body: unknown): number => ((body as { gameState: string }).gameState === 'OFF' ? 5000 : 1),
        });

        expect((await cache.get(URL_A))!.expiresAt).toBe(clock.now + 5000);
      },
    );

    it(
      'stores immutable responses and never refetches them',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 200,
            body: {
              gameState: 'OFF',
            },
          },
        ]);
        const {
          client,
          cache,
          clock,
        } = build({
          fetch: fake.fetch,
        });
        const request = {
          url: URL_A,
          ttl: 1000,
          immutable: (body: unknown): boolean => ((body as { gameState: string }).gameState === 'OFF'),
        };

        await client.get(request);
        clock.now += 365 * 24 * 60 * 60 * 1000;

        expect((await cache.get(URL_A))!.immutable).toBe(true);
        expect((await client.get(request)).cache).toBe('hit');
        expect(fake.calls).toHaveLength(1);
      },
    );

    it(
      'retries 5xx and network errors, then succeeds',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 503,
          },
          new TypeError('fetch failed'),
          {
            status: 200,
            body: 'ok',
          },
        ]);
        const {
          client,
          sleeps,
        } = build({
          fetch: fake.fetch,
        });

        const response = await client.get({
          url: URL_A,
          ttl: 1000,
        });

        expect(response.data).toBe('ok');
        expect(fake.calls).toHaveLength(3);
        expect(sleeps).toEqual([
          300,
          600,
        ]);
      },
    );

    it(
      'gives up after two retries',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 500,
          },
        ]);
        const { client } = build({
          fetch: fake.fetch,
        });

        await expect(client.get({
          url: URL_A,
          ttl: 1000,
        })).rejects.toThrow(NhlUnavailableError);
        expect(fake.calls).toHaveLength(3);
      },
    );

    it(
      'waits for Retry-After on 429 instead of adding backoff on top',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 429,
            headers: {
              'Retry-After': '2',
            },
          },
          {
            status: 200,
            body: 'ok',
          },
        ]);
        const {
          client,
          sleeps,
        } = build({
          fetch: fake.fetch,
        });

        await client.get({
          url: URL_A,
          ttl: 1000,
        });

        expect(sleeps).toEqual([2000]);
      },
    );

    it(
      'does not retry 404',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 404,
          },
        ]);
        const { client } = build({
          fetch: fake.fetch,
        });

        await expect(client.get({
          url: URL_A,
          ttl: 1000,
        })).rejects.toThrow(NhlNotFoundError);
        expect(fake.calls).toHaveLength(1);
      },
    );

    it(
      'does not retry other 4xx',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 400,
          },
        ]);
        const { client } = build({
          fetch: fake.fetch,
        });

        await expect(client.get({
          url: URL_A,
          ttl: 1000,
        })).rejects.toThrow(NhlRequestError);
        expect(fake.calls).toHaveLength(1);
      },
    );

    it(
      'treats a timeout as retryable',
      async (): Promise<void> => {
        const timeout = new DOMException(
          'The operation timed out.',
          'TimeoutError',
        );
        const fake = scripted([
          timeout,
        ]);
        const { client } = build({
          fetch: fake.fetch,
        });

        await expect(client.get({
          url: URL_A,
          ttl: 1000,
        })).rejects.toThrow(/timed out after 10000 ms/);
        expect(fake.calls).toHaveLength(3);
      },
    );

    it(
      'rejects a body that is not JSON',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 200,
          },
        ]);
        const { client } = build({
          fetch: fake.fetch,
        });

        await expect(client.get({
          url: URL_A,
          ttl: 1000,
        })).rejects.toThrow(/not valid JSON/);
      },
    );

    it(
      'serves stale cache when a refresh fails',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 200,
            body: 'old',
          },
          {
            status: 503,
          },
        ]);
        const {
          client,
          clock,
        } = build({
          fetch: fake.fetch,
        });

        await client.get({
          url: URL_A,
          ttl: 1000,
        });
        const fetchedAt = clock.now;
        clock.now += 5000;

        const response = await client.get({
          url: URL_A,
          ttl: 1000,
        });

        expect(response).toEqual({
          data: 'old',
          fetchedAt,
          stale: true,
          cache: 'stale',
        });
      },
    );

    it(
      'does not serve stale cache for a 404',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 200,
            body: 'old',
          },
          {
            status: 404,
          },
        ]);
        const {
          client,
          clock,
        } = build({
          fetch: fake.fetch,
        });

        await client.get({
          url: URL_A,
          ttl: 1000,
        });
        clock.now += 5000;

        await expect(client.get({
          url: URL_A,
          ttl: 1000,
        })).rejects.toThrow(NhlNotFoundError);
      },
    );

    it(
      'shares one fetch between concurrent identical requests',
      async (): Promise<void> => {
        const fake = scripted([
          {
            status: 200,
            body: 'ok',
          },
        ]);
        const { client } = build({
          fetch: fake.fetch,
        });

        await Promise.all([
          client.get({
            url: URL_A,
            ttl: 1000,
          }),
          client.get({
            url: URL_A,
            ttl: 1000,
          }),
        ]);

        expect(fake.calls).toHaveLength(1);
      },
    );

    it(
      'caps concurrent upstream requests',
      async (): Promise<void> => {
        let active = 0;
        let peak = 0;

        /**
         * Tracks how many requests are open at once.
         *
         * @returns {Promise<Response>} An empty JSON response after a short delay.
         */
        const slow = async (): Promise<Response> => {
          active++;
          peak = Math.max(
            peak,
            active,
          );
          await new Promise((resolve: (value: unknown) => void): void => {
            setTimeout(
              resolve,
              5,
            );
          });
          active--;

          return new Response('{}');
        };
        const { client } = build({
          fetch: slow as typeof fetch,
          concurrency: 2,
        });

        await Promise.all(Array.from(
          {
            length: 6,
          },
          (_: unknown, index: number): Promise<unknown> => (client.get({
            url: `${URL_A}?n=${index}`,
            ttl: 1000,
          })),
        ));

        expect(peak).toBe(2);
      },
    );
  },
);
