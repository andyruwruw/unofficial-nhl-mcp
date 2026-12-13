// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { RateLimiter } from '../../../src/server/rate-limiter';

describe(
  'RateLimiter',
  (): void => {
    it(
      'allows a burst up to the limit, then refuses with a retry delay',
      (): void => {
        const clock = {
          now: 0,
        };
        const limiter = new RateLimiter(
          3,
          (): number => (clock.now),
        );

        expect([
          limiter.take('a').allowed,
          limiter.take('a').allowed,
          limiter.take('a').allowed,
        ]).toEqual([
          true,
          true,
          true,
        ]);
        expect(limiter.take('a')).toEqual({
          allowed: false,
          retryAfterSeconds: 20,
        });
      },
    );

    it(
      'refills over time',
      (): void => {
        const clock = {
          now: 0,
        };
        const limiter = new RateLimiter(
          60,
          (): number => (clock.now),
        );

        for (let index = 0; index < 60; index++) {
          limiter.take('a');
        }

        expect(limiter.take('a').allowed).toBe(false);

        clock.now += 1000;

        expect(limiter.take('a').allowed).toBe(true);
        expect(limiter.take('a').allowed).toBe(false);
      },
    );

    it(
      'tracks keys separately',
      (): void => {
        const limiter = new RateLimiter(
          1,
          (): number => (0),
        );

        expect(limiter.take('a').allowed).toBe(true);
        expect(limiter.take('b').allowed).toBe(true);
        expect(limiter.take('a').allowed).toBe(false);
        expect(limiter.size).toBe(2);
      },
    );
  },
);
