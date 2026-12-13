/**
 * Base class for failures talking to the NHL APIs.
 */
export abstract class NhlError extends Error {
  /**
   * URL of the request that failed.
   */
  readonly url: string;

  /**
   * Creates an NHL error.
   *
   * @param {string} message Description of the failure.
   * @param {string} url URL of the request that failed.
   */
  constructor(
    message: string,
    url: string,
  ) {
    super(message);
    this.name = new.target.name;
    this.url = url;
  }
}

/**
 * The NHL returned 404, usually for a bad game, player or team ID.
 */
export class NhlNotFoundError extends NhlError {
  /**
   * Creates a not found error.
   *
   * @param {string} url URL that returned 404.
   */
  constructor(url: string) {
    super(
      `NHL API returned 404 for ${url}`,
      url,
    );
  }
}

/**
 * The NHL rejected the request with a 4xx other than 404. Retrying won't help.
 */
export class NhlRequestError extends NhlError {
  /**
   * HTTP status the NHL returned.
   */
  readonly status: number;

  /**
   * Creates a request error.
   *
   * @param {string} url URL that was rejected.
   * @param {number} status HTTP status returned.
   */
  constructor(
    url: string,
    status: number,
  ) {
    super(
      `NHL API rejected ${url} with HTTP ${status}`,
      url,
    );
    this.status = status;
  }
}

/**
 * The upstream answered with a body that isn't JSON, such as an HTML page. Retrying won't help.
 */
export class NhlInvalidResponseError extends NhlError {
  /**
   * Creates an invalid response error.
   *
   * @param {string} url URL that answered.
   * @param {string} reason What was wrong with the body.
   */
  constructor(
    url: string,
    reason: string,
  ) {
    super(
      `NHL API ${reason} for ${url}`,
      url,
    );
  }
}

/**
 * The NHL couldn't be reached, timed out or kept failing.
 */
export class NhlUnavailableError extends NhlError {
  /**
   * Creates an unavailable error.
   *
   * @param {string} url URL that failed.
   * @param {string} reason Short description of the last failure.
   */
  constructor(
    url: string,
    reason: string,
  ) {
    super(
      `NHL API is unavailable (${reason}) for ${url}`,
      url,
    );
  }
}
