/**
 * Normalizes names for forgiving comparisons.
 */
export class TextMatcher {
  /**
   * Lowercases, strips accents and punctuation, and collapses whitespace, so `Montréal` matches `montreal` and `St. Louis` matches `st louis`.
   *
   * @param {string} value Text to normalize.
   * @returns {string} The normalized text.
   */
  static normalize(value: string): string {
    return value.normalize('NFD')
      .replace(
        /[̀-ͯ]/g,
        '',
      )
      .toLowerCase()
      .replace(
        /[^a-z0-9]+/g,
        ' ',
      )
      .trim();
  }

  /**
   * Checks whether every word of the query appears, in order, as whole words in the text.
   *
   * @param {string} text Normalized text to search.
   * @param {string} query Normalized query.
   * @returns {boolean} True when the query's words are a contiguous run of the text's words.
   */
  static containsWords(
    text: string,
    query: string,
  ): boolean {
    if (!query) {
      return false;
    }

    return ` ${text} `.includes(` ${query} `);
  }
}
