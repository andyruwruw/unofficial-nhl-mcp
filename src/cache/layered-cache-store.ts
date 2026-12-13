// Local Imports
import { CacheStore } from './cache-store';

// Types
import type { CacheEntry } from './cache-store';

/**
 * Checks a fast store first and a persistent store second, promoting persistent hits into the fast store. Writes go to both; the persistent store decides what it keeps.
 */
export class LayeredCacheStore extends CacheStore {
  /**
   * Creates a layered cache.
   *
   * @param {CacheStore} fast Store checked first, usually memory.
   * @param {CacheStore} persistent Store checked second, usually disk.
   */
  constructor(
    private readonly fast: CacheStore,
    private readonly persistent: CacheStore,
  ) {
    super();
  }

  /**
   * Reads from the fast store, then the persistent one.
   *
   * @param {string} key Cache key.
   * @returns {Promise<CacheEntry<T> | undefined>} The entry, or undefined.
   */
  override async get<T>(key: string): Promise<CacheEntry<T> | undefined> {
    const fast = await this.fast.get<T>(key);
    if (fast) {
      return fast;
    }

    const persistent = await this.persistent.get<T>(key);
    if (persistent) {
      await this.fast.set(
        key,
        persistent,
      );
    }

    return persistent;
  }

  /**
   * Writes to both stores.
   *
   * @param {string} key Cache key.
   * @param {CacheEntry<T>} entry Value and timing to store.
   * @returns {Promise<void>} Resolves once both writes finish.
   */
  override async set<T>(
    key: string,
    entry: CacheEntry<T>,
  ): Promise<void> {
    await Promise.all([
      this.fast.set(
        key,
        entry,
      ),
      this.persistent.set(
        key,
        entry,
      ),
    ]);
  }

  /**
   * Removes from both stores.
   *
   * @param {string} key Cache key.
   * @returns {Promise<void>} Resolves once both are removed.
   */
  override async delete(key: string): Promise<void> {
    await Promise.all([
      this.fast.delete(key),
      this.persistent.delete(key),
    ]);
  }
}
