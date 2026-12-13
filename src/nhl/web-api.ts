// Local Imports
import {
  DraftRankingsResponseSchema,
  DraftPicksResponseSchema,
  StandingsResponseSchema,
  LeadersResponseSchema,
  OddsResponseSchema,
  PlayoffBracketSchema,
  PlayoffSeriesSchema,
  SeasonListSchema,
} from './schemas/league-schemas';
import {
  ScheduleResponseSchema,
  ScoreResponseSchema,
  GameLandingSchema,
  PlayByPlaySchema,
  RightRailSchema,
  BoxscoreSchema,
} from './schemas/game-schemas';
import {
  ClubScheduleResponseSchema,
  ClubStatsResponseSchema,
  RosterResponseSchema,
} from './schemas/team-schemas';
import {
  PlayerSearchResponseSchema,
  GameLogResponseSchema,
  PlayerLandingSchema,
} from './schemas/player-schemas';
import {
  EdgeGoalieSchema,
  EdgeSkaterSchema,
} from './schemas/edge-schemas';
import { CachePolicy } from './cache-policy';
import { NhlApi } from './nhl-api';

// Types
import type {
  EdgeGoalie,
  EdgeSkater,
} from './schemas/edge-schemas';
import type {
  DraftRankingsResponse,
  DraftPicksResponse,
  StandingsResponse,
  LeadersResponse,
  OddsResponse,
  PlayoffBracket,
  PlayoffSeries,
} from './schemas/league-schemas';
import type {
  ScheduleResponse,
  ScoreResponse,
  GameLanding,
  PlayByPlay,
  RightRail,
  Boxscore,
} from './schemas/game-schemas';
import type {
  ClubScheduleResponse,
  ClubStatsResponse,
  RosterResponse,
} from './schemas/team-schemas';
import type {
  PlayerSearchResult,
  GameLogResponse,
  PlayerLanding,
} from './schemas/player-schemas';
import type { NhlResponse } from './nhl-client';

/**
 * Game type codes the NHL uses: 1 preseason, 2 regular season, 3 playoffs.
 */
export type GameType = 1 | 2 | 3;

/**
 * Options for a player search.
 */
export interface PlayerSearchOptions {
  /**
   * Name or partial name to search for.
   */
  query: string;

  /**
   * Maximum results to return.
   */
  limit: number;

  /**
   * When true, only active players; when false or omitted, everyone.
   */
  activeOnly?: boolean;
}

/**
 * Endpoints on `api-web.nhle.com/v1`, plus the player search host.
 */
export class WebApi extends NhlApi {
  /**
   * Base URL of the web API.
   */
  static readonly BASE_URL = 'https://api-web.nhle.com/v1';

  /**
   * Base URL of the player search API.
   */
  static readonly SEARCH_URL = 'https://search.d3.nhle.com/api/v1/search/player';

  /**
   * Every season ID, oldest first. The last entry is the current season.
   *
   * @returns {Promise<NhlResponse<number[]>>} Season IDs such as 20252026.
   */
  seasons(): Promise<NhlResponse<number[]>> {
    return this.request(
      `${WebApi.BASE_URL}/season`,
      CachePolicy.SEARCH,
      SeasonListSchema,
    );
  }

  /**
   * Scores for every game on a date.
   *
   * @param {string} date Date as `YYYY-MM-DD`.
   * @returns {Promise<NhlResponse<ScoreResponse>>} Scores for the date.
   */
  score(date: string): Promise<NhlResponse<ScoreResponse>> {
    return this.request(
      `${WebApi.BASE_URL}/score/${WebApi.segment(date)}`,
      (body: unknown): number => (CachePolicy.forGameStates(WebApi.gameStates((body as ScoreResponse).games))),
      ScoreResponseSchema,
      (body: unknown): boolean => (CachePolicy.allOfficial(WebApi.gameStates((body as ScoreResponse).games))),
    );
  }

  /**
   * League-wide schedule for the week starting on a date.
   *
   * @param {string} date Date as `YYYY-MM-DD`.
   * @returns {Promise<NhlResponse<ScheduleResponse>>} A week of games.
   */
  schedule(date: string): Promise<NhlResponse<ScheduleResponse>> {
    return this.request(
      `${WebApi.BASE_URL}/schedule/${WebApi.segment(date)}`,
      (body: unknown): number => (CachePolicy.forGameStates(WebApi.weekStates(body))),
      ScheduleResponseSchema,
      (body: unknown): boolean => (CachePolicy.allOfficial(WebApi.weekStates(body))),
    );
  }

  /**
   * Gamecenter landing data: teams, score, scoring summary, three stars and penalties.
   *
   * @param {number} gameId NHL game ID.
   * @returns {Promise<NhlResponse<GameLanding>>} Landing data.
   */
  gameLanding(gameId: number): Promise<NhlResponse<GameLanding>> {
    return this.request(
      `${WebApi.BASE_URL}/gamecenter/${WebApi.segment(gameId)}/landing`,
      CachePolicy.fromGameBody,
      GameLandingSchema,
      CachePolicy.isOfficialGame,
    );
  }

  /**
   * Gamecenter boxscore with per-player stats.
   *
   * @param {number} gameId NHL game ID.
   * @returns {Promise<NhlResponse<Boxscore>>} Boxscore data.
   */
  boxscore(gameId: number): Promise<NhlResponse<Boxscore>> {
    return this.request(
      `${WebApi.BASE_URL}/gamecenter/${WebApi.segment(gameId)}/boxscore`,
      CachePolicy.fromGameBody,
      BoxscoreSchema,
      CachePolicy.isOfficialGame,
    );
  }

  /**
   * Gamecenter right rail with team stat comparisons. The body has no game state, so the caller passes it.
   *
   * @param {number} gameId NHL game ID.
   * @param {string} gameState The game's current state, from another gamecenter call.
   * @returns {Promise<NhlResponse<RightRail>>} Right-rail data.
   */
  rightRail(
    gameId: number,
    gameState: string,
  ): Promise<NhlResponse<RightRail>> {
    return this.request(
      `${WebApi.BASE_URL}/gamecenter/${WebApi.segment(gameId)}/right-rail`,
      CachePolicy.forGameState(gameState),
      RightRailSchema,
      (): boolean => (gameState === CachePolicy.OFFICIAL_STATE),
    );
  }

  /**
   * Full play-by-play feed.
   *
   * @param {number} gameId NHL game ID.
   * @returns {Promise<NhlResponse<PlayByPlay>>} Play-by-play data.
   */
  playByPlay(gameId: number): Promise<NhlResponse<PlayByPlay>> {
    return this.request(
      `${WebApi.BASE_URL}/gamecenter/${WebApi.segment(gameId)}/play-by-play`,
      CachePolicy.fromGameBody,
      PlayByPlaySchema,
      CachePolicy.isOfficialGame,
    );
  }

  /**
   * League standings, current or as of a date.
   *
   * @param {string} [date = 'now'] Date as `YYYY-MM-DD`, or `now`.
   * @returns {Promise<NhlResponse<StandingsResponse>>} Standings for every team.
   */
  standings(date: string = 'now'): Promise<NhlResponse<StandingsResponse>> {
    return this.request(
      `${WebApi.BASE_URL}/standings/${WebApi.segment(date)}`,
      CachePolicy.SCHEDULE,
      StandingsResponseSchema,
    );
  }

  /**
   * A team's roster.
   *
   * @param {string} team Team abbreviation such as `TOR`.
   * @param {number | 'current'} [season = 'current'] Season ID, or `current`.
   * @returns {Promise<NhlResponse<RosterResponse>>} Forwards, defensemen and goalies.
   */
  async roster(
    team: string,
    season: number | 'current' = 'current',
  ): Promise<NhlResponse<RosterResponse>> {
    const past = await this.isPastSeason(season);

    return this.request(
      `${WebApi.BASE_URL}/roster/${WebApi.segment(team)}/${WebApi.segment(season)}`,
      CachePolicy.STATS,
      RosterResponseSchema,
      (): boolean => (past),
    );
  }

  /**
   * A team's full-season schedule.
   *
   * @param {string} team Team abbreviation.
   * @param {number | 'now'} [season = 'now'] Season ID, or `now`.
   * @returns {Promise<NhlResponse<ClubScheduleResponse>>} Every game that season.
   */
  async clubScheduleSeason(
    team: string,
    season: number | 'now' = 'now',
  ): Promise<NhlResponse<ClubScheduleResponse>> {
    const past = await this.isPastSeason(season);

    return this.request(
      `${WebApi.BASE_URL}/club-schedule-season/${WebApi.segment(team)}/${WebApi.segment(season)}`,
      CachePolicy.SCHEDULE,
      ClubScheduleResponseSchema,
      (): boolean => (past),
    );
  }

  /**
   * A team's schedule for one month.
   *
   * @param {string} team Team abbreviation.
   * @param {string} [month = 'now'] Month as `YYYY-MM`, or `now`.
   * @returns {Promise<NhlResponse<ClubScheduleResponse>>} Games that month.
   */
  clubScheduleMonth(
    team: string,
    month: string = 'now',
  ): Promise<NhlResponse<ClubScheduleResponse>> {
    return this.request(
      `${WebApi.BASE_URL}/club-schedule/${WebApi.segment(team)}/month/${WebApi.segment(month)}`,
      CachePolicy.SCHEDULE,
      ClubScheduleResponseSchema,
    );
  }

  /**
   * A team's season stats for skaters and goalies.
   *
   * @param {string} team Team abbreviation.
   * @param {number} season Season ID.
   * @param {GameType} gameType 2 for regular season, 3 for playoffs.
   * @returns {Promise<NhlResponse<ClubStatsResponse>>} Skater and goalie lines.
   */
  async clubStats(
    team: string,
    season: number,
    gameType: GameType,
  ): Promise<NhlResponse<ClubStatsResponse>> {
    const past = await this.isPastSeason(season);

    return this.request(
      `${WebApi.BASE_URL}/club-stats/${WebApi.segment(team)}/${WebApi.segment(season)}/${WebApi.segment(gameType)}`,
      CachePolicy.STATS,
      ClubStatsResponseSchema,
      (): boolean => (past),
    );
  }

  /**
   * A player's page: bio, featured stats, career totals, last five games and season history.
   *
   * @param {number} playerId NHL player ID.
   * @returns {Promise<NhlResponse<PlayerLanding>>} Player data.
   */
  playerLanding(playerId: number): Promise<NhlResponse<PlayerLanding>> {
    return this.request(
      `${WebApi.BASE_URL}/player/${WebApi.segment(playerId)}/landing`,
      CachePolicy.STATS,
      PlayerLandingSchema,
    );
  }

  /**
   * A player's game-by-game log for a season.
   *
   * @param {number} playerId NHL player ID.
   * @param {number} season Season ID.
   * @param {GameType} gameType 2 for regular season, 3 for playoffs.
   * @returns {Promise<NhlResponse<GameLogResponse>>} Game log data.
   */
  async playerGameLog(
    playerId: number,
    season: number,
    gameType: GameType,
  ): Promise<NhlResponse<GameLogResponse>> {
    const past = await this.isPastSeason(season);

    return this.request(
      `${WebApi.BASE_URL}/player/${WebApi.segment(playerId)}/game-log/${WebApi.segment(season)}/${WebApi.segment(gameType)}`,
      CachePolicy.STATS,
      GameLogResponseSchema,
      (): boolean => (past),
    );
  }

  /**
   * Playoff bracket for the playoffs that end in the given year.
   *
   * @param {number} year Calendar year of the playoffs, e.g. 2025 for the 2024-25 season.
   * @returns {Promise<NhlResponse<PlayoffBracket>>} Every series.
   */
  playoffBracket(year: number): Promise<NhlResponse<PlayoffBracket>> {
    return this.request(
      `${WebApi.BASE_URL}/playoff-bracket/${WebApi.segment(year)}`,
      CachePolicy.SCHEDULE,
      PlayoffBracketSchema,
    );
  }

  /**
   * Games in one playoff series.
   *
   * @param {number} season Season ID.
   * @param {string} letter Series letter, `a` through `o`.
   * @returns {Promise<NhlResponse<PlayoffSeries>>} The series and its games.
   */
  playoffSeries(
    season: number,
    letter: string,
  ): Promise<NhlResponse<PlayoffSeries>> {
    return this.request(
      `${WebApi.BASE_URL}/schedule/playoff-series/${WebApi.segment(season)}/${WebApi.segment(letter.toLowerCase())}`,
      (body: unknown): number => (CachePolicy.forGameStates(WebApi.gameStates((body as PlayoffSeries).games))),
      PlayoffSeriesSchema,
    );
  }

  /**
   * Draft prospect rankings.
   *
   * @param {number | 'now'} [year = 'now'] Draft year, or `now`.
   * @param {number} [category = 1] 1 North American skaters, 2 international skaters, 3 North American goalies, 4 international goalies.
   * @returns {Promise<NhlResponse<DraftRankingsResponse>>} Ranked prospects.
   */
  draftRankings(
    year: number | 'now' = 'now',
    category: number = 1,
  ): Promise<NhlResponse<DraftRankingsResponse>> {
    const path = year === 'now' ? 'now' : `${WebApi.segment(year)}/${WebApi.segment(category)}`;

    return this.request(
      `${WebApi.BASE_URL}/draft/rankings/${path}`,
      CachePolicy.SEARCH,
      DraftRankingsResponseSchema,
    );
  }

  /**
   * Draft selections. With `now` the NHL returns only the first round of the latest draft, so pass a year for other rounds.
   *
   * @param {number | 'now'} [year = 'now'] Draft year, or `now`.
   * @param {number | 'all'} [round = 'all'] Round number, or `all`; ignored with `now`.
   * @returns {Promise<NhlResponse<DraftPicksResponse>>} Picks made.
   */
  draftPicks(
    year: number | 'now' = 'now',
    round: number | 'all' = 'all',
  ): Promise<NhlResponse<DraftPicksResponse>> {
    const path = year === 'now' ? 'now' : `${WebApi.segment(year)}/${WebApi.segment(round)}`;

    return this.request(
      `${WebApi.BASE_URL}/draft/picks/${path}`,
      (body: unknown): number => (CachePolicy.read(
        body,
        'state',
      ) === 'over' ? CachePolicy.FINAL : CachePolicy.LIVE),
      DraftPicksResponseSchema,
      (body: unknown): boolean => (year !== 'now' && CachePolicy.read(
        body,
        'state',
      ) === 'over'),
    );
  }

  /**
   * NHL Edge tracking for a skater: speeds, distance, shot locations and zone time.
   *
   * @param {number} playerId Player ID.
   * @param {number} season Season ID.
   * @param {GameType} gameType 2 or 3.
   * @returns {Promise<NhlResponse<EdgeSkater>>} The tracking data.
   */
  async edgeSkater(
    playerId: number,
    season: number,
    gameType: GameType,
  ): Promise<NhlResponse<EdgeSkater>> {
    const past = await this.isPastSeason(season);

    return this.request(
      `${WebApi.BASE_URL}/edge/skater-detail/${WebApi.segment(playerId)}/${WebApi.segment(season)}/${WebApi.segment(gameType)}`,
      CachePolicy.STATS,
      EdgeSkaterSchema,
      (): boolean => (past),
    );
  }

  /**
   * NHL Edge tracking for a goalie: rate stats and saves by shot location.
   *
   * @param {number} playerId Player ID.
   * @param {number} season Season ID.
   * @param {GameType} gameType 2 or 3.
   * @returns {Promise<NhlResponse<EdgeGoalie>>} The tracking data.
   */
  async edgeGoalie(
    playerId: number,
    season: number,
    gameType: GameType,
  ): Promise<NhlResponse<EdgeGoalie>> {
    const past = await this.isPastSeason(season);

    return this.request(
      `${WebApi.BASE_URL}/edge/goalie-detail/${WebApi.segment(playerId)}/${WebApi.segment(season)}/${WebApi.segment(gameType)}`,
      CachePolicy.STATS,
      EdgeGoalieSchema,
      (): boolean => (past),
    );
  }

  /**
   * Betting odds from the NHL's partner sportsbook for a country.
   *
   * @param {string} country Two-letter country code, e.g. US or CA.
   * @returns {Promise<NhlResponse<OddsResponse>>} Odds for upcoming and live games.
   */
  odds(country: string): Promise<NhlResponse<OddsResponse>> {
    return this.request(
      `${WebApi.BASE_URL}/partner-game/${WebApi.segment(country)}/now`,
      CachePolicy.SCHEDULE,
      OddsResponseSchema,
    );
  }

  /**
   * Top players in every leaders category.
   *
   * @param {'skater' | 'goalie'} entity Skaters or goalies.
   * @param {number} season Season ID.
   * @param {GameType} gameType 2 or 3.
   * @param {number} limit Players per category.
   * @returns {Promise<NhlResponse<LeadersResponse>>} Leaders by category.
   */
  async leaders(
    entity: 'skater' | 'goalie',
    season: number,
    gameType: GameType,
    limit: number,
  ): Promise<NhlResponse<LeadersResponse>> {
    const past = await this.isPastSeason(season);

    return this.request(
      `${WebApi.BASE_URL}/${entity}-stats-leaders/${WebApi.segment(season)}/${WebApi.segment(gameType)}?limit=${WebApi.segment(limit)}`,
      CachePolicy.STATS,
      LeadersResponseSchema,
      (): boolean => (past),
    );
  }

  /**
   * Searches players by name.
   *
   * @param {PlayerSearchOptions} options Query, limit and active filter.
   * @returns {Promise<NhlResponse<PlayerSearchResult[]>>} Matching players.
   */
  searchPlayers(options: PlayerSearchOptions): Promise<NhlResponse<PlayerSearchResult[]>> {
    const params = new URLSearchParams({
      culture: 'en-us',
      limit: String(options.limit),
      q: options.query,
    });

    if (options.activeOnly) {
      params.set(
        'active',
        'true',
      );
    }

    return this.request(
      `${WebApi.SEARCH_URL}?${params.toString()}`,
      CachePolicy.SEARCH,
      PlayerSearchResponseSchema,
    );
  }

  /**
   * Whether a season is over, judged against the NHL's own season list.
   *
   * @param {number | string} season Season ID, or a placeholder such as `now`.
   * @returns {Promise<boolean>} True for a numeric season before the current one.
   */
  private async isPastSeason(season: number | string): Promise<boolean> {
    if (typeof season !== 'number') {
      return false;
    }

    const current = (await this.seasons()).data.at(-1);

    return current !== undefined && season < current;
  }

  /**
   * Collects game states from every day of a schedule body.
   *
   * @param {unknown} body Schedule response body.
   * @returns {string[]} States of every game that week.
   */
  private static weekStates(body: unknown): string[] {
    return ((body as ScheduleResponse).gameWeek ?? []).flatMap((day: ScheduleResponse['gameWeek'][number]): string[] => (WebApi.gameStates(day.games)));
  }

  /**
   * Collects game states from a list of games, tolerating a missing list.
   *
   * @param {{ gameState: string }[] | undefined} games Games from a response body.
   * @returns {string[]} Their states.
   */
  private static gameStates(games: { gameState: string }[] | undefined): string[] {
    return (games ?? []).map((game: { gameState: string }): string => (game.gameState));
  }
}
