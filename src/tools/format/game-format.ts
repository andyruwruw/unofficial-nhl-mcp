// Packages
import { z } from 'zod';

// Types
import type {
  PeriodDescriptor,
  GameTeam,
} from '../../nhl/schemas/common-schemas';
import type { GameSummary } from '../../nhl/schemas/game-schemas';
import type { DateResolver } from '../../resolve/date-resolver';

/**
 * A game time in UTC and local time.
 */
export const ZonedTimeOutput = z.object({
  utc: z.string().describe('ISO 8601 UTC.'),
  local: z.string().describe('ISO 8601 in `timezone`, with offset.'),
  timezone: z.string().describe('IANA time zone of `local`.'),
});

/**
 * Simplified game state.
 */
export const GameStateOutput = z.enum([
  'scheduled',
  'pregame',
  'live',
  'final',
  'postponed',
  'cancelled',
]);

/**
 * Simplified game state.
 */
export type GameState = z.infer<typeof GameStateOutput>;

/**
 * Kind of game.
 */
export const GameTypeOutput = z.enum([
  'preseason',
  'regular',
  'playoffs',
  'all-star',
  'other',
]);

/**
 * Kind of game.
 */
export type GameTypeName = z.infer<typeof GameTypeOutput>;

/**
 * One side of a game.
 */
export const GameTeamOutput = z.object({
  abbrev: z.string(),
  name: z.string(),
  score: z.number().optional(),
  shots: z.number().optional(),
});

/**
 * One side of a game.
 */
export type GameTeamLine = z.infer<typeof GameTeamOutput>;

/**
 * A game as returned by schedule and score tools.
 */
export const GameOutput = z.object({
  gameId: z.number(),
  gameType: GameTypeOutput,
  date: z.string().describe('Game date as the NHL lists it (YYYY-MM-DD).'),
  state: GameStateOutput,
  startTime: ZonedTimeOutput,
  venue: z.string().optional(),
  away: GameTeamOutput,
  home: GameTeamOutput,
  period: z.string()
    .optional()
    .describe('Current or final period: 1st, 2nd, 3rd, OT, 2OT, SO.'),
  clock: z.string()
    .optional()
    .describe('Time left in the period, or "intermission". Live games only.'),
  endedIn: z.enum([
    'REG',
    'OT',
    'SO',
  ])
    .optional()
    .describe('How a final game ended.'),
  broadcasts: z.array(z.string())
    .optional()
    .describe('TV and streaming networks, e.g. "SN1 (CA, national)" or "MSG (US, home)".'),
});

/**
 * A game as returned by schedule and score tools.
 */
export type Game = z.infer<typeof GameOutput>;

/**
 * What formatting a game needs besides the game itself.
 */
export interface GameFormatContext {
  /**
   * Resolver for formatting times.
   */
  dates: DateResolver;

  /**
   * Zone for local times.
   */
  timezone: string;

  /**
   * Full team names by abbreviation.
   */
  names: Map<string, string>;
}

/**
 * Converts NHL game data into the trimmed shapes tools return.
 */
export class GameFormat {
  /**
   * Zone the NHL lists game dates in.
   */
  static readonly NHL_TIMEZONE = 'America/New_York';

  /**
   * NHL broadcast market codes in words.
   */
  private static readonly MARKETS: Readonly<Record<string, string>> = {
    N: 'national',
    H: 'home',
    A: 'away',
  };

  /**
   * NHL `gameType` codes.
   */
  private static readonly GAME_TYPES: Record<number, GameTypeName> = {
    1: 'preseason',
    2: 'regular',
    3: 'playoffs',
    4: 'all-star',
  };

  /**
   * Converts a game listing.
   *
   * @param {GameSummary} game NHL game.
   * @param {GameFormatContext} context Time zone, date resolver and team names.
   * @param {string} [fallbackDate] Date to use when the listing has no `gameDate`.
   * @returns {Game} The trimmed game.
   */
  static game(
    game: GameSummary,
    context: GameFormatContext,
    fallbackDate?: string,
  ): Game {
    const state = GameFormat.state(
      game.gameState,
      game.gameScheduleState,
    );
    const started = state === 'live' || state === 'final';

    return {
      gameId: game.id,
      gameType: GameFormat.gameType(game.gameType),
      date: game.gameDate ?? fallbackDate ?? context.dates.zoned(
        game.startTimeUTC,
        GameFormat.NHL_TIMEZONE,
      ).local.slice(
        0,
        10,
      ),
      state,
      startTime: context.dates.zoned(
        game.startTimeUTC,
        context.timezone,
      ),
      venue: game.venue?.default,
      away: GameFormat.team(
        game.awayTeam,
        started,
        context.names,
      ),
      home: GameFormat.team(
        game.homeTeam,
        started,
        context.names,
      ),
      period: started && game.periodDescriptor ? GameFormat.period(
        game.periodDescriptor,
        game.gameType,
      ) : undefined,
      clock: state === 'live' && game.clock ? (game.clock.inIntermission ? 'intermission' : game.clock.timeRemaining) : undefined,
      endedIn: state === 'final' ? GameFormat.endedIn(game.gameOutcome?.lastPeriodType ?? game.periodDescriptor?.periodType) : undefined,
      broadcasts: GameFormat.broadcasts(game.tvBroadcasts),
    };
  }

  /**
   * Converts one side of a game.
   *
   * @param {GameTeam} team NHL team in a game.
   * @param {boolean} started Whether to include score and shots.
   * @param {Map<string, string>} names Full team names by abbreviation.
   * @returns {GameTeamLine} The trimmed team.
   */
  static team(
    team: GameTeam,
    started: boolean,
    names: Map<string, string>,
  ): GameTeamLine {
    return {
      abbrev: team.abbrev,
      name: names.get(team.abbrev) ?? GameFormat.teamName(team),
      score: started ? team.score : undefined,
      shots: started ? team.sog : undefined,
    };
  }

  /**
   * Best available display name for a team in a game.
   *
   * @param {GameTeam} team NHL team in a game.
   * @returns {string} e.g. `Toronto Maple Leafs`, falling back to the abbreviation.
   */
  static teamName(team: GameTeam): string {
    if (team.name?.default) {
      return team.name.default;
    }

    const parts = [
      team.placeName?.default,
      team.commonName?.default,
    ].filter(Boolean);

    return parts.length ? parts.join(' ') : team.abbrev;
  }

  /**
   * Maps NHL game and schedule states to a simple state.
   *
   * @param {string} gameState NHL `gameState` (FUT, PRE, LIVE, CRIT, FINAL, OFF).
   * @param {string} [scheduleState] NHL `gameScheduleState` (OK, PPD, CNCL, ...).
   * @returns {GameState} The simplified state.
   */
  static state(
    gameState: string,
    scheduleState?: string,
  ): GameState {
    if (scheduleState === 'PPD' || scheduleState === 'SUSP') {
      return 'postponed';
    }

    if (scheduleState === 'CNCL') {
      return 'cancelled';
    }

    switch (gameState) {
      case 'PRE':
        return 'pregame';
      case 'LIVE':
      case 'CRIT':
        return 'live';
      case 'FINAL':
      case 'OFF':
        return 'final';
      default:
        return 'scheduled';
    }
  }

  /**
   * Maps an NHL game type code.
   *
   * @param {number} gameType NHL code.
   * @returns {GameTypeName} The name.
   */
  static gameType(gameType: number): GameTypeName {
    return GameFormat.GAME_TYPES[gameType] ?? 'other';
  }

  /**
   * Labels a period.
   *
   * @param {PeriodDescriptor} descriptor NHL period descriptor.
   * @param {number} gameType NHL game type, since playoff overtimes are numbered.
   * @returns {string} 1st, 2nd, 3rd, OT, 2OT or SO.
   */
  static period(
    descriptor: PeriodDescriptor,
    gameType: number,
  ): string {
    if (descriptor.periodType === 'SO') {
      return 'SO';
    }

    if (descriptor.periodType === 'OT') {
      const overtime = descriptor.number - 3;

      return gameType === 3 && overtime > 1 ? `${overtime}OT` : 'OT';
    }

    return [
      '1st',
      '2nd',
      '3rd',
    ][descriptor.number - 1] ?? `P${descriptor.number}`;
  }

  /**
   * Lists a game's TV and streaming broadcasts.
   *
   * @param {GameSummary['tvBroadcasts']} broadcasts NHL broadcasts.
   * @returns {string[] | undefined} Networks with country and market, or undefined when none are listed.
   */
  static broadcasts(broadcasts: GameSummary['tvBroadcasts']): string[] | undefined {
    if (!broadcasts?.length) {
      return undefined;
    }

    return broadcasts.map((broadcast: NonNullable<GameSummary['tvBroadcasts']>[number]): string => {
      const details = [
        broadcast.countryCode,
        GameFormat.MARKETS[broadcast.market ?? ''],
      ].filter(Boolean);

      return details.length ? `${broadcast.network} (${details.join(', ')})` : broadcast.network;
    });
  }

  /**
   * How a final game ended.
   *
   * @param {string} [lastPeriodType] NHL `gameOutcome.lastPeriodType`.
   * @returns {'REG' | 'OT' | 'SO' | undefined} The ending, when known.
   */
  static endedIn(lastPeriodType?: string): 'REG' | 'OT' | 'SO' | undefined {
    return lastPeriodType === 'REG' || lastPeriodType === 'OT' || lastPeriodType === 'SO' ? lastPeriodType : undefined;
  }
}
