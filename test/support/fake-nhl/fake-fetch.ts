// Local Imports
import { FakeMoneyPuckApi } from './fake-money-puck-api';
import { FakeRecordsApi } from './fake-records-api';
import { FakeStatsApi } from './fake-stats-api';
import { FakeEspnApi } from './fake-espn-api';
import { FakeWebApi } from './fake-web-api';

// Types
import type { FakeResponse } from './fake-web-api';

/**
 * Rewrites a fake body before it is served.
 */
export type FakeTransform = (url: string, body: unknown) => unknown;

/**
 * Fake fetch that answers NHL, ESPN and MoneyPuck requests from an invented league, so tests run offline without real data.
 */
export class FakeFetch {
  /**
   * Builds the fetch function to inject into `NhlClient`.
   *
   * @param {FakeTransform} [transform] Rewrites a body before it is served, to simulate states the fake league doesn't have.
   * @returns {typeof fetch} The fake fetch.
   */
  static create(transform?: FakeTransform): typeof fetch {
    /**
     * Answers one request.
     *
     * @param {string | URL | Request} input Requested URL.
     * @returns {Promise<Response>} The fake response.
     */
    const fake = async (input: string | URL | Request): Promise<Response> => {
      const url = input instanceof Request ? input.url : String(input);
      const response = FakeFetch.respond(url);
      const body = transform ? transform(
        url,
        structuredClone(response.body),
      ) : response.body;

      return new Response(
        typeof body === 'string' ? body : JSON.stringify(body),
        {
          status: response.status,
        },
      );
    };

    return fake as typeof fetch;
  }

  /**
   * Routes a URL to the fake API for its host.
   *
   * @param {string} raw URL.
   * @returns {FakeResponse} The response.
   */
  static respond(raw: string): FakeResponse {
    const url = new URL(raw);
    const hosts: Record<string, (target: URL) => FakeResponse | undefined> = {
      'api.nhle.com': (target: URL): FakeResponse | undefined => (FakeStatsApi.respond(target)),
      'records.nhl.com': (target: URL): FakeResponse | undefined => (FakeRecordsApi.respond(target)),
      'site.api.espn.com': (target: URL): FakeResponse | undefined => (FakeEspnApi.respond(target)),
      'moneypuck.com': (target: URL): FakeResponse | undefined => (FakeMoneyPuckApi.respond(target)),
    };
    const response = (hosts[url.hostname] ?? ((target: URL): FakeResponse | undefined => (FakeWebApi.respond(target))))(url);
    if (!response) {
      throw new Error(`The fake NHL API has no response for ${raw}. Add a route in test/support/fake-nhl/.`);
    }

    return response;
  }
}
