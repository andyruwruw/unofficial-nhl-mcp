// Local Imports
import {
  FranchiseTeamTotalsListSchema,
  FranchiseDetailListSchema,
  SkaterCareerListSchema,
  GoalieCareerListSchema,
  AwardDetailListSchema,
  TrophyListSchema,
} from './schemas/records-schemas';
import { CayenneQueryBuilder } from './cayenne-query-builder';
import { CachePolicy } from './cache-policy';
import { NhlApi } from './nhl-api';

// Types
import type {
  FranchiseTeamTotals,
  FranchiseDetail,
  SkaterCareer,
  GoalieCareer,
  AwardDetail,
  Trophy,
} from './schemas/records-schemas';
import type {
  CayenneCondition,
  CayenneSort,
} from './cayenne-query-builder';
import type { NhlResponse } from './nhl-client';

/**
 * Endpoints on `records.nhl.com/site/api`: franchise history, career totals and awards.
 */
export class RecordsApi extends NhlApi {
  /**
   * Base URL of the records API.
   */
  static readonly BASE_URL = 'https://records.nhl.com/site/api';

  /**
   * All-time totals for every team name of every franchise, regular season and playoffs.
   *
   * @returns {Promise<NhlResponse<FranchiseTeamTotals[]>>} The totals.
   */
  async franchiseTeamTotals(): Promise<NhlResponse<FranchiseTeamTotals[]>> {
    return RecordsApi.rows(await this.request(
      `${RecordsApi.BASE_URL}/franchise-team-totals`,
      CachePolicy.FINAL,
      FranchiseTeamTotalsListSchema,
    ));
  }

  /**
   * History pages for every franchise.
   *
   * @returns {Promise<NhlResponse<FranchiseDetail[]>>} The pages.
   */
  async franchiseDetails(): Promise<NhlResponse<FranchiseDetail[]>> {
    return RecordsApi.rows(await this.request(
      `${RecordsApi.BASE_URL}/franchise-detail`,
      CachePolicy.FINAL,
      FranchiseDetailListSchema,
    ));
  }

  /**
   * Every NHL trophy and award.
   *
   * @returns {Promise<NhlResponse<Trophy[]>>} The trophies.
   */
  async trophies(): Promise<NhlResponse<Trophy[]>> {
    return RecordsApi.rows(await this.request(
      `${RecordsApi.BASE_URL}/trophy`,
      CachePolicy.FINAL,
      TrophyListSchema,
    ));
  }

  /**
   * Award results, newest season first.
   *
   * @param {CayenneCondition[]} conditions Filters, e.g. trophy, player or season.
   * @param {number} limit Maximum rows.
   * @param {number} [start] Rows to skip.
   * @returns {Promise<NhlResponse<AwardDetail[]>>} The results.
   */
  async awards(
    conditions: CayenneCondition[],
    limit: number,
    start = 0,
  ): Promise<NhlResponse<AwardDetail[]>> {
    return RecordsApi.rows(await this.request(
      RecordsApi.query(
        'award-details',
        conditions,
        [
          {
            property: 'seasonId',
            direction: 'DESC',
          },
        ],
        limit,
        start,
      ),
      CachePolicy.FINAL,
      AwardDetailListSchema,
    ));
  }

  /**
   * A franchise's top career scorers in the regular season.
   *
   * @param {number} franchiseId Franchise ID.
   * @param {number} limit Maximum rows.
   * @returns {Promise<NhlResponse<SkaterCareer[]>>} Skaters by points.
   */
  async skaterCareers(
    franchiseId: number,
    limit: number,
  ): Promise<NhlResponse<SkaterCareer[]>> {
    return RecordsApi.rows(await this.request(
      RecordsApi.query(
        'skater-career-scoring-regular-season',
        [
          {
            property: 'franchiseId',
            operator: '=',
            value: franchiseId,
          },
        ],
        [
          {
            property: 'points',
            direction: 'DESC',
          },
        ],
        limit,
      ),
      CachePolicy.FINAL,
      SkaterCareerListSchema,
    ));
  }

  /**
   * A franchise's winningest goalies in the regular season.
   *
   * @param {number} franchiseId Franchise ID.
   * @param {number} limit Maximum rows.
   * @returns {Promise<NhlResponse<GoalieCareer[]>>} Goalies by wins.
   */
  async goalieCareers(
    franchiseId: number,
    limit: number,
  ): Promise<NhlResponse<GoalieCareer[]>> {
    return RecordsApi.rows(await this.request(
      RecordsApi.query(
        'goalie-career-stats',
        [
          {
            property: 'franchiseId',
            operator: '=',
            value: franchiseId,
          },
          {
            property: 'gameTypeId',
            operator: '=',
            value: 2,
          },
        ],
        [
          {
            property: 'wins',
            direction: 'DESC',
          },
        ],
        limit,
      ),
      CachePolicy.FINAL,
      GoalieCareerListSchema,
    ));
  }

  /**
   * Builds a filtered, sorted URL.
   *
   * @param {string} path Endpoint path.
   * @param {CayenneCondition[]} conditions Filters.
   * @param {CayenneSort[]} sort Sort order.
   * @param {number} limit Maximum rows.
   * @param {number} [start] Rows to skip.
   * @returns {string} The URL.
   */
  private static query(
    path: string,
    conditions: CayenneCondition[],
    sort: CayenneSort[],
    limit: number,
    start = 0,
  ): string {
    return `${RecordsApi.BASE_URL}/${path}?${CayenneQueryBuilder.params({
      conditions,
      sort,
      limit,
      start,
    }).toString()}`;
  }

  /**
   * Unwraps a list response.
   *
   * @param {NhlResponse<{ data: T[] }>} response List response.
   * @returns {NhlResponse<T[]>} The rows.
   */
  private static rows<T>(response: NhlResponse<{ data: T[] }>): NhlResponse<T[]> {
    return {
      ...response,
      data: response.data.data,
    };
  }
}
