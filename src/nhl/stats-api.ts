// Local Imports
import { StatsTeamListSchema } from './schemas/league-schemas';
import { CayenneQueryBuilder } from './cayenne-query-builder';
import { ShiftChartSchema } from './schemas/game-schemas';
import { StatsListSchema } from './schemas/common-schemas';
import { CachePolicy } from './cache-policy';
import { NhlApi } from './nhl-api';

// Types
import type { StatsTeam } from './schemas/league-schemas';
import type { StatsList } from './schemas/common-schemas';
import type { ShiftChart } from './schemas/game-schemas';
import type { StatsQuery } from './cayenne-query-builder';
import type { NhlResponse } from './nhl-client';

/**
 * Which kind of entity a stats report covers.
 */
export type StatsEntity = 'skater' | 'goalie' | 'team';

/**
 * Endpoints on `api.nhle.com/stats/rest`.
 */
export class StatsApi extends NhlApi {
  /**
   * Base URL of the stats REST API.
   */
  static readonly BASE_URL = 'https://api.nhle.com/stats/rest/en';

  /**
   * Report names must be plain identifiers such as `summary` or `timeonice`.
   */
  private static readonly REPORT = /^[A-Za-z]+$/;

  /**
   * Runs a stats report.
   *
   * @param {StatsEntity} entity Skater, goalie or team.
   * @param {string} report Report name such as `summary`, `realtime` or `timeonice`.
   * @param {StatsQuery} query Conditions, sort and paging.
   * @returns {Promise<NhlResponse<StatsList>>} Matching rows and the total count.
   */
  report(
    entity: StatsEntity,
    report: string,
    query: StatsQuery,
  ): Promise<NhlResponse<StatsList>> {
    if (!StatsApi.REPORT.test(report)) {
      throw new Error(`Invalid stats report name: ${report}`);
    }

    return this.request(
      `${StatsApi.BASE_URL}/${entity}/${report}?${CayenneQueryBuilder.params(query).toString()}`,
      CachePolicy.STATS,
      StatsListSchema,
    );
  }

  /**
   * Every shift in a game.
   *
   * @param {number} gameId Game ID.
   * @returns {Promise<NhlResponse<ShiftChart>>} Shifts and goal markers.
   */
  shiftChart(
    gameId: number,
    gameState: string,
  ): Promise<NhlResponse<ShiftChart>> {
    return this.request(
      `${StatsApi.BASE_URL}/shiftcharts?${new URLSearchParams({
        cayenneExp: CayenneQueryBuilder.expression([
          {
            property: 'gameId',
            operator: '=',
            value: gameId,
          },
        ]),
      }).toString()}`,
      CachePolicy.forGameState(gameState),
      ShiftChartSchema,
      (): boolean => (gameState === CachePolicy.OFFICIAL_STATE),
    );
  }

  /**
   * Every franchise the NHL has had, including relocated and defunct teams.
   *
   * @returns {Promise<NhlResponse<StatsTeam[]>>} Team entries with tri-codes and franchise IDs.
   */
  async teams(): Promise<NhlResponse<StatsTeam[]>> {
    const response = await this.request(
      `${StatsApi.BASE_URL}/team`,
      CachePolicy.FINAL,
      StatsTeamListSchema,
    );

    return {
      ...response,
      data: response.data.data,
    };
  }
}
