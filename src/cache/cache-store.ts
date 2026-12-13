/**
 * A cached value plus the timing needed to decide whether it is fresh or stale.
 */
export interface CacheEntry<T> {
  /**
   * The cached value.
   */
  value: T;

  /**
   * Epoch milliseconds when the value was fetched.
   */
  fetchedAt: number;

  /**
   * Epoch milliseconds after which the value is stale.
   */
  expiresAt: number;

  /**
   * True for data that will never change, such as an official final game. Immutable entries never go stale and are the only ones persisted to disk.
   */
  immutable?: boolean;
}

/**
 * Contract for cache backends. Stores keep expired entries readable so callers can serve stale data when a refresh fails.
 */
export abstract class CacheStore {
  /**
   * Reads an entry, including one that has expired.
   *
   * @param {string} key Cache key.
   * @returns {Promise<CacheEntry<T> | undefined>} The entry, or undefined when the key isn't cached.
   */
  abstract get<T>(key: string): Promise<CacheEntry<T> | undefined>;

  /**
   * Writes an entry.
   *
   * @param {string} key Cache key.
   * @param {CacheEntry<T>} entry Value and timing to store.
   * @returns {Promise<void>} Resolves once stored.
   */
  abstract set<T>(
    key: string,
    entry: CacheEntry<T>,
  ): Promise<void>;

  /**
   * Removes an entry.
   *
   * @param {string} key Cache key.
   * @returns {Promise<void>} Resolves once removed.
   */
  abstract delete(key: string): Promise<void>;

  /**
   * Checks whether an entry can be served without refreshing.
   *
   * @param {CacheEntry<unknown>} entry Entry to check.
   * @param {number} [now = Date.now()] Current epoch milliseconds.
   * @returns {boolean} True when the entry is immutable or hasn't expired.
   */
  static isFresh(
    entry: CacheEntry<unknown>,
    now: number = Date.now(),
  ): boolean {
    return entry.immutable === true || now < entry.expiresAt;
  }
}
