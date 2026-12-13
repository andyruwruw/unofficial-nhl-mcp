// Types
import type { NhlServices } from '../server/nhl-services';
import type { TeamInfo } from '../resolve/team-resolver';
import type { NhlResponse } from '../nhl/nhl-client';

/**
 * Freshness fields added to a tool's output when any data behind it was stale.
 */
export interface Freshness {
  /**
   * True when the NHL couldn't be reached and cached data was served instead.
   */
  stale?: true;

  /**
   * When the oldest stale data was fetched, as ISO 8601 UTC.
   */
  fetchedAt?: string;
}

/**
 * Per-invocation state for one tool call: the services plus whether any response served was stale.
 */
export class ToolCall {
  /**
   * Fetch time of the oldest stale response, in epoch milliseconds.
   */
  private staleSince?: number;

  /**
   * Caveats to report alongside the output.
   */
  private readonly caveats: string[] = [];

  /**
   * Creates a call.
   *
   * @param {NhlServices} services Shared services.
   */
  constructor(readonly services: NhlServices) {}

  /**
   * Unwraps a response, remembering if it was stale.
   *
   * @param {NhlResponse<T>} response Response from an API wrapper.
   * @returns {T} The response data.
   */
  data<T>(response: NhlResponse<T>): T {
    if (response.stale) {
      this.staleSince = Math.min(
        this.staleSince ?? response.fetchedAt,
        response.fetchedAt,
      );
    }

    return response.data;
  }

  /**
   * Full team names by abbreviation, for responses that only carry nicknames.
   *
   * @returns {Promise<Map<string, string>>} e.g. `TOR` to `Toronto Maple Leafs`.
   */
  async teamNames(): Promise<Map<string, string>> {
    const teams = await this.services.teams.teams();

    return new Map(teams.map((team: TeamInfo): [string, string] => ([
      team.abbrev,
      team.name,
    ])));
  }

  /**
   * Records a caveat for the output, such as why a result is empty.
   *
   * @param {string} message Caveat for the agent.
   */
  note(message: string): void {
    this.caveats.push(message);
  }

  /**
   * Notes field for the output.
   *
   * @returns {{ notes?: string[] }} Empty when there were no caveats.
   */
  notes(): { notes?: string[] } {
    return this.caveats.length === 0 ? {} : {
      notes: [
        ...this.caveats,
      ],
    };
  }

  /**
   * Freshness fields for the output.
   *
   * @returns {Freshness} Empty when everything was fresh.
   */
  freshness(): Freshness {
    if (this.staleSince === undefined) {
      return {};
    }

    return {
      stale: true,
      fetchedAt: new Date(this.staleSince).toISOString(),
    };
  }
}
