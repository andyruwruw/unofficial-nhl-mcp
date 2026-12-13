/**
 * Limits how many async tasks run at once; extra tasks wait in FIFO order.
 */
export class Semaphore {
  /**
   * Tasks currently running.
   */
  private active = 0;

  /**
   * Wake-up callbacks for tasks waiting for a slot.
   */
  private readonly waiting: (() => void)[] = [];

  /**
   * Creates a semaphore.
   *
   * @param {number} limit Maximum number of tasks running at once.
   */
  constructor(private readonly limit: number) {}

  /**
   * Runs a task once a slot is free.
   *
   * @param {() => Promise<T>} task Work to run.
   * @returns {Promise<T>} The task's result.
   */
  async run<T>(task: () => Promise<T>): Promise<T> {
    await this.acquire();

    try {
      return await task();
    } finally {
      this.release();
    }
  }

  /**
   * Number of tasks currently running.
   *
   * @returns {number} Active count.
   */
  get running(): number {
    return this.active;
  }

  /**
   * Waits for a free slot and claims it.
   *
   * @returns {Promise<void>} Resolves once the slot is claimed.
   */
  private async acquire(): Promise<void> {
    if (this.active < this.limit) {
      this.active++;

      return;
    }

    await new Promise<void>((resolve: () => void): void => {
      this.waiting.push(resolve);
    });
  }

  /**
   * Hands the slot to the next waiting task, or frees it.
   */
  private release(): void {
    const next = this.waiting.shift();
    if (next) {
      next();

      return;
    }

    this.active--;
  }
}
