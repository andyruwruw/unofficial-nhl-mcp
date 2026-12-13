// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { MemoryCacheStore } from '../../../src/cache/memory-cache-store';
import { CacheStore } from '../../../src/cache/cache-store';

/**
 * Builds an entry fetched at `fetchedAt` that expires `ttl` milliseconds later.
 *
 * @param {string} value Cached value.
 * @param {number} fetchedAt Epoch milliseconds of the fetch.
 * @param {number} ttl Time to live in milliseconds.
 * @returns {{ value: string, fetchedAt: number, expiresAt: number }} The entry.
 */
const entry = (
  value: string,
  fetchedAt: number,
  ttl: number,
): { value: string, fetchedAt: number, expiresAt: number } => ({
  value,
  fetchedAt,
  expiresAt: fetchedAt + ttl,
});

describe(
  'MemoryCacheStore',
  (): void => {
    it(
      'misses on an unknown key',
      async (): Promise<void> => {
        const store = new MemoryCacheStore(10);

        expect(await store.get('nope')).toBeUndefined();
      },
    );

    it(
      'returns a stored entry',
      async (): Promise<void> => {
        const store = new MemoryCacheStore(10);

        await store.set(
          'a',
          entry(
            'one',
            1000,
            500,
          ),
        );

        expect(await store.get('a')).toEqual({
          value: 'one',
          fetchedAt: 1000,
          expiresAt: 1500,
        });
      },
    );

    it(
      'keeps expired entries readable and reports them as stale',
      async (): Promise<void> => {
        const store = new MemoryCacheStore(10);

        await store.set(
          'a',
          entry(
            'one',
            1000,
            500,
          ),
        );
        const found = await store.get<string>('a');

        expect(found).toBeDefined();
        expect(CacheStore.isFresh(
          found!,
          1499,
        )).toBe(true);
        expect(CacheStore.isFresh(
          found!,
          1500,
        )).toBe(false);
      },
    );

    it(
      'evicts the least recently used entry past the limit',
      async (): Promise<void> => {
        const store = new MemoryCacheStore(2);

        await store.set(
          'a',
          entry(
            'one',
            0,
            1,
          ),
        );
        await store.set(
          'b',
          entry(
            'two',
            0,
            1,
          ),
        );
        await store.get('a');
        await store.set(
          'c',
          entry(
            'three',
            0,
            1,
          ),
        );

        expect(await store.get('a')).toBeDefined();
        expect(await store.get('b')).toBeUndefined();
        expect(store.size).toBe(2);
      },
    );

    it(
      'deletes entries',
      async (): Promise<void> => {
        const store = new MemoryCacheStore(10);

        await store.set(
          'a',
          entry(
            'one',
            0,
            1,
          ),
        );
        await store.delete('a');

        expect(await store.get('a')).toBeUndefined();
      },
    );

    it(
      'evicts the least recently used entries when over its size limit',
      async (): Promise<void> => {
        const store = new MemoryCacheStore(
          100,
          25,
        );

        await store.set(
          'a',
          entry(
            'x'.repeat(8),
            0,
            1000,
          ),
        );
        await store.set(
          'b',
          entry(
            'y'.repeat(8),
            0,
            1000,
          ),
        );
        await store.get('a');
        await store.set(
          'c',
          entry(
            'z'.repeat(8),
            0,
            1000,
          ),
        );

        expect(store.keys().sort()).toEqual([
          'a',
          'c',
        ]);
      },
    );
  },
);
