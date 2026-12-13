/**
 * Seeded pseudo-random numbers, so the fake NHL data is the same on every run. Each seed gives its own stream, so results don't depend on call order.
 */
export class FakeRandom {
  /**
   * Generator state.
   */
  private state: number;

  /**
   * Starts a stream from a seed.
   *
   * @param {...(string | number)} seed Parts of the seed, e.g. an entity kind and its ID.
   */
  constructor(...seed: (string | number)[]) {
    this.state = FakeRandom.hash(seed.join(':'));
  }

  /**
   * Next number in [0, 1).
   *
   * @returns {number} The number.
   */
  next(): number {
    this.state = (this.state + 0x6D2B79F5) | 0;

    let value = Math.imul(
      this.state ^ (this.state >>> 15),
      1 | this.state,
    );

    value = (value + Math.imul(
      value ^ (value >>> 7),
      61 | value,
    )) ^ value;

    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  }

  /**
   * Integer in [min, max].
   *
   * @param {number} min Lowest value.
   * @param {number} max Highest value.
   * @returns {number} The integer.
   */
  int(
    min: number,
    max: number,
  ): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /**
   * True with the given probability.
   *
   * @param {number} probability Chance of true, 0 to 1.
   * @returns {boolean} The outcome.
   */
  chance(probability: number): boolean {
    return this.next() < probability;
  }

  /**
   * One item from a list.
   *
   * @param {readonly T[]} items Items to choose from.
   * @returns {T} The chosen item.
   */
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)]!;
  }

  /**
   * A shuffled copy of a list.
   *
   * @param {readonly T[]} items Items to shuffle.
   * @returns {T[]} The shuffled copy.
   */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];

    for (let index = copy.length - 1; index > 0; index--) {
      const swap = Math.floor(this.next() * (index + 1));

      [
        copy[index],
        copy[swap],
      ] = [
        copy[swap]!,
        copy[index]!,
      ];
    }

    return copy;
  }

  /**
   * Game clock time within a period.
   *
   * @returns {string} Time as mm:ss.
   */
  clock(): string {
    const seconds = this.int(
      5,
      1195,
    );

    return `${String(Math.floor(seconds / 60)).padStart(
      2,
      '0',
    )}:${String(seconds % 60).padStart(
      2,
      '0',
    )}`;
  }

  /**
   * FNV-1a hash of a string.
   *
   * @param {string} text Text to hash.
   * @returns {number} 32-bit hash.
   */
  private static hash(text: string): number {
    let hash = 0x811C9DC5;

    for (let index = 0; index < text.length; index++) {
      hash = Math.imul(
        hash ^ text.charCodeAt(index),
        0x01000193,
      );
    }

    return hash >>> 0;
  }
}
