// Packages
import {
  writeFile,
  readFile,
  readdir,
  rename,
  utimes,
  mkdir,
  stat,
  rm,
} from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

// Local Imports
import { CacheStore } from './cache-store';

// Types
import type { CacheEntry } from './cache-store';
import type { AppLogger } from '../logger';

/**
 * Size and recency of one cached file.
 */
interface DiskFile {
  /**
   * Size in bytes.
   */
  size: number;

  /**
   * Recency counter; higher was used more recently.
   */
  used: number;
}

/**
 * Persists immutable entries as JSON files so they survive restarts. Mutable entries are ignored; they belong in memory. When the files exceed the size limit, the least recently used are deleted; they are simply fetched again if asked for.
 */
export class DiskCacheStore extends CacheStore {
  /**
   * Whether the directory has been created yet.
   */
  private ready?: Promise<void>;

  /**
   * Files on disk by name, loaded on first use.
   */
  private index?: Promise<Map<string, DiskFile>>;

  /**
   * Total size of the indexed files in bytes.
   */
  private total = 0;

  /**
   * Last recency value handed out.
   */
  private clock = 0;

  /**
   * Creates a disk cache.
   *
   * @param {string} directory Directory to store files in; created on first write.
   * @param {AppLogger} logger Logger for unreadable files and write failures.
   * @param {number} [maxBytes = Infinity] Size limit for all files together.
   */
  constructor(
    readonly directory: string,
    private readonly logger: AppLogger,
    private readonly maxBytes: number = Number.POSITIVE_INFINITY,
  ) {
    super();
  }

  /**
   * Reads an entry and marks it recently used. A corrupt file is deleted and treated as a miss.
   *
   * @param {string} key Cache key.
   * @returns {Promise<CacheEntry<T> | undefined>} The entry, or undefined.
   */
  override async get<T>(key: string): Promise<CacheEntry<T> | undefined> {
    const name = DiskCacheStore.nameFor(key);
    const file = join(
      this.directory,
      name,
    );
    let text: string;

    try {
      text = await readFile(
        file,
        'utf8',
      );
    } catch {
      return undefined;
    }

    try {
      const stored = JSON.parse(text) as { key: string, entry: CacheEntry<T> };
      if (stored.key === key && stored.entry?.immutable === true) {
        await this.touch(name);

        return stored.entry;
      }
    } catch {
      this.logger.warn(
        {
          file,
        },
        'removing unreadable disk cache file',
      );
    }

    await this.remove(name);

    return undefined;
  }

  /**
   * Writes an immutable entry atomically, then evicts the least recently used files if over the size limit. Ignores mutable entries and entries larger than the whole limit. Write failures are logged, not thrown, since the disk tier is only an optimization.
   *
   * @param {string} key Cache key.
   * @param {CacheEntry<T>} entry Value and timing to store.
   * @returns {Promise<void>} Resolves once written or abandoned.
   */
  override async set<T>(
    key: string,
    entry: CacheEntry<T>,
  ): Promise<void> {
    if (entry.immutable !== true) {
      return;
    }

    const text = JSON.stringify({
      key,
      entry,
    });
    const size = Buffer.byteLength(text);
    if (size > this.maxBytes) {
      return;
    }

    const name = DiskCacheStore.nameFor(key);
    const file = join(
      this.directory,
      name,
    );
    const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;

    try {
      this.ready ??= mkdir(
        this.directory,
        {
          recursive: true,
        },
      ).then((): void => undefined);
      await this.ready;

      const index = await this.load();

      await writeFile(
        temporary,
        text,
      );
      await rename(
        temporary,
        file,
      );

      this.total += size - (index.get(name)?.size ?? 0);
      index.set(
        name,
        {
          size,
          used: ++this.clock,
        },
      );
      await this.evict(index);
    } catch (error) {
      this.ready = undefined;
      this.logger.warn(
        {
          directory: this.directory,
          err: error,
        },
        'could not write to the disk cache',
      );
    }
  }

  /**
   * Removes an entry.
   *
   * @param {string} key Cache key.
   * @returns {Promise<void>} Resolves once removed.
   */
  override async delete(key: string): Promise<void> {
    await this.remove(DiskCacheStore.nameFor(key));
  }

  /**
   * Total size of the cached files.
   *
   * @returns {Promise<number>} Bytes.
   */
  async size(): Promise<number> {
    await this.load();

    return this.total;
  }

  /**
   * Loads the index once, ordering existing files by modification time so recency survives restarts.
   *
   * @returns {Promise<Map<string, DiskFile>>} Files by name.
   */
  private load(): Promise<Map<string, DiskFile>> {
    this.index ??= this.scan();

    return this.index;
  }

  /**
   * Lists the cached files with their sizes, deleting leftovers from interrupted writes.
   *
   * @returns {Promise<Map<string, DiskFile>>} Files by name, least recently used first.
   */
  private async scan(): Promise<Map<string, DiskFile>> {
    let names: string[];

    try {
      names = await readdir(this.directory);
    } catch {
      return new Map();
    }

    const found: { name: string, size: number, modified: number }[] = [];

    for (const name of names) {
      const file = join(
        this.directory,
        name,
      );

      if (name.endsWith('.tmp')) {
        await rm(
          file,
          {
            force: true,
          },
        );
        continue;
      }

      if (!name.endsWith('.json')) {
        continue;
      }

      try {
        const info = await stat(file);

        found.push({
          name,
          size: info.size,
          modified: info.mtimeMs,
        });
      } catch {
        continue;
      }
    }

    found.sort((a: { modified: number }, b: { modified: number }): number => (a.modified - b.modified));

    return new Map(found.map((file: { name: string, size: number }): [string, DiskFile] => {
      this.total += file.size;

      return [
        file.name,
        {
          size: file.size,
          used: ++this.clock,
        },
      ];
    }));
  }

  /**
   * Marks a file recently used, in memory and in its modification time for the next restart.
   *
   * @param {string} name File name.
   * @returns {Promise<void>} Resolves once marked.
   */
  private async touch(name: string): Promise<void> {
    const file = (await this.load()).get(name);
    if (!file) {
      return;
    }

    file.used = ++this.clock;

    const now = new Date();

    await utimes(
      join(
        this.directory,
        name,
      ),
      now,
      now,
    ).catch((): void => undefined);
  }

  /**
   * Deletes the least recently used files until the total fits the size limit.
   *
   * @param {Map<string, DiskFile>} index Files by name.
   * @returns {Promise<void>} Resolves once under the limit.
   */
  private async evict(index: Map<string, DiskFile>): Promise<void> {
    if (this.total <= this.maxBytes) {
      return;
    }

    const oldest = [...index.entries()].sort((a: [string, DiskFile], b: [string, DiskFile]): number => (a[1].used - b[1].used));
    const removed: string[] = [];

    for (const [name] of oldest) {
      if (this.total <= this.maxBytes) {
        break;
      }

      removed.push(name);
      await this.remove(name);
    }

    this.logger.debug(
      {
        removed: removed.length,
        bytes: this.total,
      },
      'evicted disk cache files over the size limit',
    );
  }

  /**
   * Deletes a file and drops it from the index.
   *
   * @param {string} name File name.
   * @returns {Promise<void>} Resolves once removed.
   */
  private async remove(name: string): Promise<void> {
    const index = await this.load();
    const file = index.get(name);

    if (file) {
      index.delete(name);
      this.total -= file.size;
    }

    await rm(
      join(
        this.directory,
        name,
      ),
      {
        force: true,
      },
    );
  }

  /**
   * Maps a key to its file name.
   *
   * @param {string} key Cache key.
   * @returns {string} File name.
   */
  private static nameFor(key: string): string {
    return `${createHash('sha256').update(key)
      .digest('hex')}.json`;
  }
}
