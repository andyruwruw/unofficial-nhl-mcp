// Local Imports
import {
  NhlInvalidResponseError,
  NhlUnavailableError,
  NhlNotFoundError,
  NhlRequestError,
} from '../nhl/nhl-errors';
import { ResolveError } from '../resolve/resolve-error';

// Types
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { AppLogger } from '../logger';

/**
 * Turns thrown errors into `isError` tool results an agent can act on.
 */
export class ToolErrors {
  /**
   * Builds an error result.
   *
   * @param {string} message Message for the agent.
   * @returns {CallToolResult} An `isError` result.
   */
  static result(message: string): CallToolResult {
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: message,
        },
      ],
    };
  }

  /**
   * Maps an error to a result, logging anything unexpected.
   *
   * @param {string} tool Name of the tool that failed.
   * @param {unknown} error What was thrown.
   * @param {AppLogger} logger Where to log unexpected failures.
   * @returns {CallToolResult} An `isError` result.
   */
  static fromError(
    tool: string,
    error: unknown,
    logger: AppLogger,
  ): CallToolResult {
    if (error instanceof ResolveError) {
      return ToolErrors.result(error.message);
    }

    if (error instanceof NhlNotFoundError) {
      return ToolErrors.result('The NHL has no data for that request. Check that the IDs, team, season and date are right; a game or season may not exist yet.');
    }

    if (error instanceof NhlInvalidResponseError) {
      return ToolErrors.result('That endpoint returned something other than JSON, such as a web page. Retrying won\'t help; use a JSON API endpoint.');
    }

    if (error instanceof NhlUnavailableError) {
      return ToolErrors.result('The NHL API is unavailable right now and nothing cached could be served. Try again in a minute.');
    }

    if (error instanceof NhlRequestError) {
      return ToolErrors.result(`The NHL API rejected the request (HTTP ${error.status}). Check the inputs.`);
    }

    logger.error(
      {
        tool,
        err: error,
      },
      'tool failed',
    );

    return ToolErrors.result(`${tool} failed unexpectedly: ${error instanceof Error ? error.message : String(error)}`);
  }
}
