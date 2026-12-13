/**
 * A tool input that couldn't be resolved: an unknown or ambiguous team or player, or a malformed date or season. The message is written for the agent to act on.
 */
export class ResolveError extends Error {
  /**
   * Possible intended values, when the input was ambiguous or close to something valid.
   */
  readonly candidates: string[];

  /**
   * Creates a resolve error.
   *
   * @param {string} message What went wrong and what to try instead.
   * @param {string[]} [candidates = []] Possible intended values.
   */
  constructor(
    message: string,
    candidates: string[] = [],
  ) {
    super(message);
    this.name = 'ResolveError';
    this.candidates = candidates;
  }
}
