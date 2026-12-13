/**
 * Shares one in-flight promise between concurrent callers asking for the same key.
 */
export class RequestCoalescer {
  /**
   * Promises still running, by key.
   */
  private readonly pending = new Map<string, Promise<unknown>>();

  /**
   * Runs the task, or joins the task already running for this key.
   *
   * @param {string} key Identifies identical requests.
   * @param {() => Promise<T>} task Work to run when nothing is in flight for the key.
   * @returns {Promise<T>} The shared result.
   */
  run<T>(
    key: string,
    task: () => Promise<T>,
  ): Promise<T> {
    const existing = this.pending.get(key);
    if (existing) {
      return existing as Promise<T>;
    }

    const promise = task().finally((): void => {
      this.pending.delete(key);
    });
    this.pending.set(
      key,
      promise,
    );

    return promise;
  }

  /**
   * Number of keys with a task in flight.
   *
   * @returns {number} In-flight count.
   */
  get size(): number {
    return this.pending.size;
  }
}
