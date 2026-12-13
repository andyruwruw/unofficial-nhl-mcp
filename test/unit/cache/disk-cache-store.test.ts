// Packages
import {
  writeFileSync,
  readdirSync,
  mkdtempSync,
  rmSync,
} from 'node:fs';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Local Imports
import { LayeredCacheStore } from '../../../src/cache/layered-cache-store';
import { MemoryCacheStore } from '../../../src/cache/memory-cache-store';
import { DiskCacheStore } from '../../../src/cache/disk-cache-store';
import { CacheStore } from '../../../src/cache/cache-store';
import { Logger } from '../../../src/logger';

/**
 * An immutable entry, long expired, to prove immutability beats expiry.
 */
const IMMUTABLE = {
  value: {
    gameState: 'OFF',
  },
  fetchedAt: 1,
  expiresAt: 2,
  immutable: true,
};

/**
 * An ordinary entry.
 */
const MUTABLE = {
  value: 'live',
  fetchedAt: 1,
  expiresAt: 2,
};

describe(
  'DiskCacheStore',
  (): void => {
    let directory: string;

    beforeEach((): void => {
      directory = mkdtempSync(join(
        tmpdir(),
        'nhl-cache-',
      ));
    });

    afterEach((): void => {
      rmSync(
        directory,
        {
          recursive: true,
          force: true,
        },
      );
    });

    /**
     * Creates a store on the test directory.
     *
     * @param {string} [path = directory] Directory to use.
     * @returns {DiskCacheStore} The store.
     */
    const store = (path: string = directory): DiskCacheStore => (new DiskCacheStore(
      path,
      Logger.silent(),
    ));

    it(
      'persists immutable entries across instances',
      async (): Promise<void> => {
        await store().set(
          'game',
          IMMUTABLE,
        );

        expect(await store().get('game')).toEqual(IMMUTABLE);
      },
    );

    it(
      'treats immutable entries as fresh forever',
      (): void => {
        expect(CacheStore.isFresh(
          IMMUTABLE,
          Number.MAX_SAFE_INTEGER,
        )).toBe(true);
        expect(CacheStore.isFresh(
          MUTABLE,
          3,
        )).toBe(false);
      },
    );

    it(
      'ignores mutable entries',
      async (): Promise<void> => {
        await store().set(
          'scores',
          MUTABLE,
        );

        expect(await store().get('scores')).toBeUndefined();
      },
    );

    it(
      'creates its directory on first write',
      async (): Promise<void> => {
        const nested = join(
          directory,
          'a',
          'b',
        );

        await store(nested).set(
          'game',
          IMMUTABLE,
        );

        expect(readdirSync(nested)).toHaveLength(1);
      },
    );

    it(
      'logs instead of throwing when the directory cannot be written',
      async (): Promise<void> => {
        const blocker = join(
          directory,
          'blocker',
        );

        writeFileSync(
          blocker,
          'a file where a directory should be',
        );

        await expect(store(join(
          blocker,
          'cache',
        )).set(
          'game',
          IMMUTABLE,
        )).resolves.toBeUndefined();
      },
    );

    it(
      'removes a corrupt file and reports a miss',
      async (): Promise<void> => {
        const disk = store();

        await disk.set(
          'game',
          IMMUTABLE,
        );

        const [file] = readdirSync(directory);

        writeFileSync(
          join(
            directory,
            file!,
          ),
          '{not json',
        );

        expect(await disk.get('game')).toBeUndefined();
        expect(readdirSync(directory)).toHaveLength(0);
      },
    );

    it(
      'evicts the least recently used files when over its size limit',
      async (): Promise<void> => {
        const bytes = Buffer.byteLength(JSON.stringify({
          key: 'a',
          entry: IMMUTABLE,
        }));
        const disk = new DiskCacheStore(
          directory,
          Logger.silent(),
          bytes * 2,
        );

        await disk.set(
          'a',
          IMMUTABLE,
        );
        await disk.set(
          'b',
          IMMUTABLE,
        );
        await disk.get('a');
        await disk.set(
          'c',
          IMMUTABLE,
        );

        expect(await disk.get('a')).toEqual(IMMUTABLE);
        expect(await disk.get('b')).toBeUndefined();
        expect(await disk.get('c')).toEqual(IMMUTABLE);
        expect(await disk.size()).toBe(bytes * 2);
      },
    );

    it(
      'counts files already on disk after a restart',
      async (): Promise<void> => {
        await store().set(
          'a',
          IMMUTABLE,
        );

        const bytes = Buffer.byteLength(JSON.stringify({
          key: 'a',
          entry: IMMUTABLE,
        }));
        const restarted = new DiskCacheStore(
          directory,
          Logger.silent(),
          bytes,
        );

        expect(await restarted.size()).toBe(bytes);

        await restarted.set(
          'b',
          IMMUTABLE,
        );

        expect(await restarted.get('a')).toBeUndefined();
        expect(await restarted.get('b')).toEqual(IMMUTABLE);
      },
    );

    it(
      'skips an entry larger than the whole limit',
      async (): Promise<void> => {
        const disk = new DiskCacheStore(
          directory,
          Logger.silent(),
          10,
        );

        await disk.set(
          'game',
          IMMUTABLE,
        );

        expect(readdirSync(directory)).toHaveLength(0);
      },
    );

    it(
      'deletes entries',
      async (): Promise<void> => {
        const disk = store();

        await disk.set(
          'game',
          IMMUTABLE,
        );
        await disk.delete('game');

        expect(await disk.get('game')).toBeUndefined();
      },
    );
  },
);

describe(
  'LayeredCacheStore',
  (): void => {
    let directory: string;

    beforeEach((): void => {
      directory = mkdtempSync(join(
        tmpdir(),
        'nhl-cache-',
      ));
    });

    afterEach((): void => {
      rmSync(
        directory,
        {
          recursive: true,
          force: true,
        },
      );
    });

    it(
      'writes through, and serves disk hits after a restart by promoting them to memory',
      async (): Promise<void> => {
        const first = new LayeredCacheStore(
          new MemoryCacheStore(10),
          new DiskCacheStore(
            directory,
            Logger.silent(),
          ),
        );

        await first.set(
          'game',
          IMMUTABLE,
        );
        await first.set(
          'scores',
          MUTABLE,
        );

        const memory = new MemoryCacheStore(10);
        const restarted = new LayeredCacheStore(
          memory,
          new DiskCacheStore(
            directory,
            Logger.silent(),
          ),
        );

        expect(await restarted.get('scores')).toBeUndefined();
        expect(await restarted.get('game')).toEqual(IMMUTABLE);
        expect(await memory.get('game')).toEqual(IMMUTABLE);
      },
    );

    it(
      'checks memory before disk',
      async (): Promise<void> => {
        const memory = new MemoryCacheStore(10);
        const disk = new DiskCacheStore(
          directory,
          Logger.silent(),
        );
        const layered = new LayeredCacheStore(
          memory,
          disk,
        );

        await disk.set(
          'game',
          IMMUTABLE,
        );
        await memory.set(
          'game',
          {
            ...IMMUTABLE,
            value: 'from memory',
          },
        );

        expect((await layered.get('game'))!.value).toBe('from memory');
      },
    );
  },
);
