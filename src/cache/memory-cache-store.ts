// Packages
import { LRUCache } from 'lru-cache';

// Local Imports
import { CacheStore } from './cache-store';

// Types
import type { CacheEntry } from './cache-store';

/**
 * In-process cache bounded by entry count and, optionally, by size. Expired entries stay readable until the LRU evicts them.
 */
export class MemoryCacheStore extends CacheStore {
  /**
   * Backing LRU map.
   */
  private readonly entries: LRUCache<string, CacheEntry<unknown>>;

  /**
   * Creates a memory cache.
   *
   * @param {number} maxEntries Maximum number of entries before the least recently used is evicted.
   * @param {number} [maxBytes] Approximate size limit for all values together, measured as JSON. Unset means no size limit.
   */
  constructor(
    maxEntries: number,
    maxBytes?: number,
  ) {
    super();
    this.entries = new LRUCache<string, CacheEntry<unknown>>(maxBytes ? {
      max: maxEntries,
      maxSize: maxBytes,
      sizeCalculation: (entry: CacheEntry<unknown>): number => (MemoryCacheStore.sizeOf(entry)),
    } : {
      max: maxEntries,
    });
  }

  /**
   * Approximate size of an entry: the length of its value as JSON.
   *
   * @param {CacheEntry<unknown>} entry Entry to measure.
   * @returns {number} Size, at least 1.
   */
  static sizeOf(entry: CacheEntry<unknown>): number {
    return Math.max(
      1,
      JSON.stringify(entry.value)?.length ?? 0,
    );
  }

  /**
   * Reads an entry, including one that has expired.
   *
   * @param {string} key Cache key.
   * @returns {Promise<CacheEntry<T> | undefined>} The entry, or undefined when the key isn't cached.
   */
  override async get<T>(key: string): Promise<CacheEntry<T> | undefined> {
    return this.entries.get(key) as CacheEntry<T> | undefined;
  }

  /**
   * Writes an entry.
   *
   * @param {string} key Cache key.
   * @param {CacheEntry<T>} entry Value and timing to store.
   * @returns {Promise<void>} Resolves once stored.
   */
  override async set<T>(
    key: string,
    entry: CacheEntry<T>,
  ): Promise<void> {
    this.entries.set(
      key,
      entry,
    );
  }

  /**
   * Removes an entry.
   *
   * @param {string} key Cache key.
   * @returns {Promise<void>} Resolves once removed.
   */
  override async delete(key: string): Promise<void> {
    this.entries.delete(key);
  }

  /**
   * Keys currently held, most recently used first.
   *
   * @returns {string[]} Cache keys.
   */
  keys(): string[] {
    return [...this.entries.keys()];
  }

  /**
   * Number of entries currently held.
   *
   * @returns {number} Entry count.
   */
  get size(): number {
    return this.entries.size;
  }
}
