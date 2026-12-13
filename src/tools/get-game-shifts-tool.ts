// Packages
import { z } from 'zod';

// Local Imports
import { ResolveError } from '../resolve/resolve-error';
import { TextMatcher } from '../resolve/text-matcher';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { GameFormat } from './format/game-format';
import { GetGameTool } from './get-game-tool';
import { NhlTool } from './nhl-tool';

// Types
import type {
  BoxscoreTeamPlayers,
  Shift,
} from '../nhl/schemas/game-schemas';
import type { GameState } from './format/game-format';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_game_shifts`.
 */
const Input = z.object({
  gameId: z.number()
    .int()
    .optional()
    .describe('NHL game ID. Or pass team and date.'),
  team: ToolInputs.team('Find this team\'s game on `date`').optional(),
  date: ToolInputs.date(),
  player: z.string()
    .min(1)
    .optional()
    .describe('Only this player (part of the name).'),
  linemates: z.boolean()
    .default(true)
    .describe('Add each skater\'s most frequent linemates by shared ice time. Default true.'),
  timezone: ToolInputs.timezone(),
});

/**
 * One player's shifts.
 */
const PlayerOutput = z.object({
  playerId: z.number(),
  name: z.string(),
  team: z.string(),
  position: z.string().optional(),
  shifts: z.number(),
  timeOnIce: z.string(),
  averageShift: z.string(),
  longestShift: z.string(),
  timeOnIceByPeriod: z.record(
    z.string(),
    z.string(),
  ),
  linemates: z.array(z.object({
    name: z.string(),
    together: z.string().describe('Ice time shared, m:ss.'),
  })).optional(),
});

/**
 * Output of `get_game_shifts`.
 */
const Output = z.object({
  gameId: z.number(),
  away: z.string(),
  home: z.string(),
  players: z.array(PlayerOutput),
});

/**
 * A shift in seconds from the start of its period.
 */
interface Interval {
  /**
   * Period number.
   */
  period: number;

  /**
   * Start, seconds into the period.
   */
  start: number;

  /**
   * End, seconds into the period.
   */
  end: number;
}

/**
 * Per-player shift summaries for one game, with who played together.
 */
export class GetGameShiftsTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Shift chart row type for an actual shift; other rows mark goals.
   */
  private static readonly SHIFT = 517;

  /**
   * Why a game has no shifts, by game state.
   */
  private static readonly NO_SHIFTS: Readonly<Partial<Record<GameState, string>>> = {
    scheduled: 'The game hasn\'t started, so there are no shifts yet.',
    pregame: 'The game hasn\'t started, so there are no shifts yet.',
    live: 'The NHL hasn\'t published shifts for this game yet; they usually appear during or shortly after it.',
    postponed: 'The game was postponed, so there are no shifts.',
    cancelled: 'The game was cancelled, so there are no shifts.',
  };

  /**
   * Linemates listed per skater.
   */
  private static readonly LINEMATES = 4;

  /**
   * Tool name.
   */
  readonly name = 'get_game_shifts';

  /**
   * Tool title.
   */
  readonly title = 'Game shifts and linemates';

  /**
   * Tool description.
   */
  readonly description = 'Shift data for one NHL game: each player\'s shift count, ice time (total and by period), average and longest shift, and the linemates they shared the most ice with, which shows the lines and defense pairs actually used. Find the game by gameId, or team plus date (default today). Optional: player, linemates. Available once a game has started.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches shifts and summarizes them per player.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The summaries.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      dates,
      stats,
      web,
    } = call.services;
    if (input.gameId !== undefined && !GetGameTool.GAME_ID.test(String(input.gameId))) {
      throw new ResolveError(`${input.gameId} is not an NHL game ID. IDs have 10 digits, e.g. 2026020486. Or pass team and date instead.`);
    }

    const gameId = input.gameId ?? await GetGameTool.findGame(
      input,
      dates.zone(input.timezone),
      call,
    );
    const landing = call.data(await web.gameLanding(gameId));
    const [
      boxscore,
      chart,
    ] = await Promise.all([
      web.boxscore(gameId),
      stats.shiftChart(
        gameId,
        landing.gameState,
      ),
    ]);
    const box = call.data(boxscore);
    const shifts = call.data(chart).data.filter((shift: Shift): boolean => (shift.typeCode === GetGameShiftsTool.SHIFT));
    const positions = GetGameShiftsTool.positions([
      box.playerByGameStats?.awayTeam,
      box.playerByGameStats?.homeTeam,
    ]);
    if (!shifts.length) {
      call.note(GetGameShiftsTool.NO_SHIFTS[GameFormat.state(
        landing.gameState,
        landing.gameScheduleState,
      )] ?? 'The NHL has no shift data for this game.');
    }

    const byPlayer = new Map<number, Shift[]>();

    for (const shift of shifts) {
      byPlayer.set(
        shift.playerId,
        [
          ...byPlayer.get(shift.playerId) ?? [],
          shift,
        ],
      );
    }

    const intervals = new Map([...byPlayer.entries()].map(([playerId, list]: [number, Shift[]]): [number, Interval[]] => ([
      playerId,
      list.map((shift: Shift): Interval => ({
        period: shift.period,
        start: GetGameShiftsTool.seconds(shift.startTime),
        end: GetGameShiftsTool.seconds(shift.endTime),
      })),
    ])));
    const query = input.player ? TextMatcher.normalize(input.player) : undefined;
    const players = [...byPlayer.entries()].map(([playerId, list]: [number, Shift[]]): z.infer<typeof PlayerOutput> => {
      const mine = intervals.get(playerId)!;
      const lengths = mine.map((interval: Interval): number => (interval.end - interval.start));
      const total = lengths.reduce((sum: number, length: number): number => (sum + length), 0);
      const byPeriod: Record<string, string> = {};
      const position = positions.get(playerId);

      for (const period of [...new Set(mine.map((interval: Interval): number => (interval.period)))].sort()) {
        byPeriod[GameFormat.period(
          {
            number: period,
            periodType: period <= 3 ? 'REG' : 'OT',
          },
          landing.gameType,
        )] = StatFormat.toi(mine.filter((interval: Interval): boolean => (interval.period === period))
          .reduce((sum: number, interval: Interval): number => (sum + interval.end - interval.start), 0))!;
      }

      return {
        playerId,
        name: `${list[0]!.firstName} ${list[0]!.lastName}`,
        team: list[0]!.teamAbbrev,
        position,
        shifts: list.length,
        timeOnIce: StatFormat.toi(total)!,
        averageShift: StatFormat.toi(total / Math.max(
          1,
          list.length,
        ))!,
        longestShift: StatFormat.toi(Math.max(
          0,
          ...lengths,
        ))!,
        timeOnIceByPeriod: byPeriod,
        linemates: input.linemates && position !== 'G' ? GetGameShiftsTool.linemates(
          playerId,
          list[0]!.teamAbbrev,
          byPlayer,
          intervals,
          positions,
        ) : undefined,
      };
    })
      .filter((player: z.infer<typeof PlayerOutput>): boolean => (!query || TextMatcher.normalize(player.name).includes(query)))
      .sort((a: z.infer<typeof PlayerOutput>, b: z.infer<typeof PlayerOutput>): number => (a.team === b.team ? GetGameShiftsTool.seconds(b.timeOnIce) - GetGameShiftsTool.seconds(a.timeOnIce) : (a.team === landing.awayTeam.abbrev ? -1 : 1)));

    if (query && shifts.length && !players.length) {
      call.note(`No player matching "${input.player}" had a shift in this game.`);
    }

    return {
      gameId,
      away: landing.awayTeam.abbrev,
      home: landing.homeTeam.abbrev,
      players,
    };
  }

  /**
   * A skater's teammates in the same position group (forwards or defense) ranked by shared ice time.
   *
   * @param {number} playerId The skater.
   * @param {string} team The skater's team.
   * @param {Map<number, Shift[]>} byPlayer Shifts by player.
   * @param {Map<number, Interval[]>} intervals Shift intervals by player.
   * @param {Map<number, string>} positions Positions by player.
   * @returns {{ name: string, together: string }[]} The top linemates.
   */
  private static linemates(
    playerId: number,
    team: string,
    byPlayer: Map<number, Shift[]>,
    intervals: Map<number, Interval[]>,
    positions: Map<number, string>,
  ): { name: string, together: string }[] {
    const mine = intervals.get(playerId)!;
    const group = GetGameShiftsTool.group(positions.get(playerId));

    return [...byPlayer.entries()].filter(([other, list]: [number, Shift[]]): boolean => (other !== playerId && list[0]!.teamAbbrev === team && GetGameShiftsTool.group(positions.get(other)) === group))
      .map(([other, list]: [number, Shift[]]): { name: string, seconds: number } => ({
        name: `${list[0]!.firstName} ${list[0]!.lastName}`,
        seconds: GetGameShiftsTool.overlap(
          mine,
          intervals.get(other)!,
        ),
      }))
      .filter((mate: { seconds: number }): boolean => (mate.seconds > 0))
      .sort((a: { seconds: number }, b: { seconds: number }): number => (b.seconds - a.seconds))
      .slice(
        0,
        GetGameShiftsTool.LINEMATES,
      )
      .map((mate: { name: string, seconds: number }): { name: string, together: string } => ({
        name: mate.name,
        together: StatFormat.toi(mate.seconds)!,
      }));
  }

  /**
   * A position's group.
   *
   * @param {string | undefined} position Position code.
   * @returns {string} G, D or F.
   */
  private static group(position: string | undefined): string {
    return position === 'G' || position === 'D' ? position : 'F';
  }

  /**
   * Seconds two players were on the ice together.
   *
   * @param {Interval[]} a First player's shifts.
   * @param {Interval[]} b Second player's shifts.
   * @returns {number} Shared seconds.
   */
  private static overlap(
    a: Interval[],
    b: Interval[],
  ): number {
    let shared = 0;

    for (const first of a) {
      for (const second of b) {
        if (first.period === second.period) {
          shared += Math.max(
            0,
            Math.min(
              first.end,
              second.end,
            ) - Math.max(
              first.start,
              second.start,
            ),
          );
        }
      }
    }

    return shared;
  }

  /**
   * Positions from the boxscore.
   *
   * @param {(BoxscoreTeamPlayers | undefined)[]} sides Away and home players.
   * @returns {Map<number, string>} Position by player ID.
   */
  private static positions(sides: (BoxscoreTeamPlayers | undefined)[]): Map<number, string> {
    const positions = new Map<number, string>();

    for (const side of sides) {
      for (const skater of [
        ...side?.forwards ?? [],
        ...side?.defense ?? [],
      ]) {
        positions.set(
          skater.playerId,
          skater.position,
        );
      }

      for (const goalie of side?.goalies ?? []) {
        positions.set(
          goalie.playerId,
          'G',
        );
      }
    }

    return positions;
  }

  /**
   * Parses m:ss or mm:ss.
   *
   * @param {string} time Time.
   * @returns {number} Seconds.
   */
  private static seconds(time: string): number {
    const [minutes, seconds] = time.split(':').map(Number);

    return ((minutes ?? 0) * 60) + (seconds ?? 0);
  }
}
