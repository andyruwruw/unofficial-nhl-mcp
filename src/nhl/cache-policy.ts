/**
 * How long a response stays fresh: a fixed number of milliseconds, or a function of the parsed body.
 */
export type Ttl = number | ((body: unknown) => number);

/**
 * Time to live rules for NHL responses, by kind of data.
 */
export class CachePolicy {
  /**
   * One second in milliseconds.
   */
  static readonly SECOND = 1000;

  /**
   * One minute in milliseconds.
   */
  static readonly MINUTE = 60 * CachePolicy.SECOND;

  /**
   * One hour in milliseconds.
   */
  static readonly HOUR = 60 * CachePolicy.MINUTE;

  /**
   * Games in progress or about to start, and anything built from them.
   */
  static readonly LIVE = 15 * CachePolicy.SECOND;

  /**
   * Schedules and standings.
   */
  static readonly SCHEDULE = 5 * CachePolicy.MINUTE;

  /**
   * Rosters, player pages and season stats.
   */
  static readonly STATS = CachePolicy.HOUR;

  /**
   * Player search results.
   */
  static readonly SEARCH = 6 * CachePolicy.HOUR;

  /**
   * Finished games, past standings and other data that no longer changes.
   */
  static readonly FINAL = 24 * CachePolicy.HOUR;

  /**
   * Injury reports and news, which change through the day.
   */
  static readonly NEWS = 15 * CachePolicy.MINUTE;

  /**
   * Game states the NHL uses once a game is over.
   */
  static readonly FINAL_STATES: ReadonlySet<string> = new Set([
    'FINAL',
    'OFF',
  ]);

  /**
   * Game states the NHL uses while a game is about to start or under way.
   */
  static readonly LIVE_STATES: ReadonlySet<string> = new Set([
    'PRE',
    'LIVE',
    'CRIT',
  ]);

  /**
   * TTL for a single game based on its `gameState`.
   *
   * @param {string | undefined} gameState The NHL game state code.
   * @returns {number} TTL in milliseconds.
   */
  static forGameState(gameState: string | undefined): number {
    if (gameState && CachePolicy.FINAL_STATES.has(gameState)) {
      return CachePolicy.FINAL;
    }

    if (gameState && CachePolicy.LIVE_STATES.has(gameState)) {
      return CachePolicy.LIVE;
    }

    return CachePolicy.SCHEDULE;
  }

  /**
   * TTL for a list of games: the shortest TTL of any game in it, or the schedule TTL when there are none.
   *
   * @param {string[]} gameStates The `gameState` of every game in the response.
   * @returns {number} TTL in milliseconds.
   */
  static forGameStates(gameStates: string[]): number {
    if (gameStates.length === 0) {
      return CachePolicy.SCHEDULE;
    }

    return Math.min(...gameStates.map((state: string): number => (CachePolicy.forGameState(state))));
  }

  /**
   * State the NHL moves a game to once its result and stats are official. `FINAL` can still see stat corrections, so only `OFF` counts as immutable.
   */
  static readonly OFFICIAL_STATE = 'OFF';

  /**
   * Whether a body with a top-level `gameState` is an official final game.
   *
   * @param {unknown} body Parsed response body.
   * @returns {boolean} True when the game is official.
   */
  static isOfficialGame(body: unknown): boolean {
    return CachePolicy.read(
      body,
      'gameState',
    ) === CachePolicy.OFFICIAL_STATE;
  }

  /**
   * Whether every game in a non-empty list is official.
   *
   * @param {string[]} gameStates States of every game in the response.
   * @returns {boolean} True when all are official.
   */
  static allOfficial(gameStates: string[]): boolean {
    return gameStates.length > 0 && gameStates.every((state: string): boolean => (state === CachePolicy.OFFICIAL_STATE));
  }

  /**
   * TTL function for a body with a top-level `gameState`, such as the gamecenter endpoints.
   *
   * @param {unknown} body Parsed response body.
   * @returns {number} TTL in milliseconds.
   */
  static fromGameBody(body: unknown): number {
    return CachePolicy.forGameState(CachePolicy.read(
      body,
      'gameState',
    ));
  }

  /**
   * Reads a string property from an unknown object.
   *
   * @param {unknown} body Object to read.
   * @param {string} key Property name.
   * @returns {string | undefined} The value when it is a string.
   */
  static read(
    body: unknown,
    key: string,
  ): string | undefined {
    if (body && typeof body === 'object' && key in body) {
      const value = (body as Record<string, unknown>)[key];

      return typeof value === 'string' ? value : undefined;
    }

    return undefined;
  }
}
