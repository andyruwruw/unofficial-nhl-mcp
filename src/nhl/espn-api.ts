// Local Imports
import {
  EspnInjuriesSchema,
  EspnTeamsSchema,
  EspnNewsSchema,
} from './schemas/espn-schemas';
import { CachePolicy } from './cache-policy';
import { NhlApi } from './nhl-api';

// Types
import type {
  EspnInjuries,
  EspnTeams,
  EspnNews,
} from './schemas/espn-schemas';
import type { NhlResponse } from './nhl-client';

/**
 * ESPN's public NHL endpoints, for injuries and news the NHL doesn't publish. Unofficial and undocumented, like the NHL's own.
 */
export class EspnApi extends NhlApi {
  /**
   * Base URL of ESPN's NHL site API.
   */
  static readonly BASE_URL = 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl';

  /**
   * The league-wide injury report.
   *
   * @returns {Promise<NhlResponse<EspnInjuries>>} Injuries grouped by team.
   */
  injuries(): Promise<NhlResponse<EspnInjuries>> {
    return this.request(
      `${EspnApi.BASE_URL}/injuries`,
      CachePolicy.NEWS,
      EspnInjuriesSchema,
    );
  }

  /**
   * Recent NHL news, league-wide or for one team.
   *
   * @param {number} limit Maximum articles.
   * @param {string} [teamId] ESPN team ID.
   * @returns {Promise<NhlResponse<EspnNews>>} The articles, newest first.
   */
  news(
    limit: number,
    teamId?: string,
  ): Promise<NhlResponse<EspnNews>> {
    const params = new URLSearchParams({
      limit: String(limit),
    });

    if (teamId) {
      params.set(
        'team',
        teamId,
      );
    }

    return this.request(
      `${EspnApi.BASE_URL}/news?${params.toString()}`,
      CachePolicy.NEWS,
      EspnNewsSchema,
    );
  }

  /**
   * ESPN's NHL teams, to map NHL teams to ESPN team IDs.
   *
   * @returns {Promise<NhlResponse<EspnTeams>>} The teams.
   */
  teams(): Promise<NhlResponse<EspnTeams>> {
    return this.request(
      `${EspnApi.BASE_URL}/teams`,
      CachePolicy.FINAL,
      EspnTeamsSchema,
    );
  }
}
