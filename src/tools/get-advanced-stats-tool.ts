// Packages
import { z } from 'zod';

// Local Imports
import { SeasonResolver } from '../resolve/season-resolver';
import { PlayerResolver } from '../resolve/player-resolver';
import { MoneyPuckApi } from '../nhl/money-puck-api';
import { ResolveError } from '../resolve/resolve-error';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type {
  MoneyPuckFile,
  MoneyPuckRow,
} from '../nhl/money-puck-api';
import type { ToolCall } from './tool-call';

/**
 * What to rank.
 */
type Category = 'skater' | 'goalie' | 'team' | 'line';

/**
 * Reads one metric from a row.
 */
type Metric = (row: MoneyPuckRow) => number | undefined;

/**
 * A numeric field.
 *
 * @param {MoneyPuckRow} row Row.
 * @param {string} key Column.
 * @returns {number | undefined} The value.
 */
const num = (row: MoneyPuckRow, key: string): number | undefined => (typeof row[key] === 'number' ? row[key] : undefined);

/**
 * The difference of two fields.
 *
 * @param {MoneyPuckRow} row Row.
 * @param {string} minuend Column to subtract from.
 * @param {string} subtrahend Column to subtract.
 * @returns {number | undefined} The difference.
 */
const diff = (row: MoneyPuckRow, minuend: string, subtrahend: string): number | undefined => {
  const a = num(
    row,
    minuend,
  );
  const b = num(
    row,
    subtrahend,
  );

  return a === undefined || b === undefined ? undefined : a - b;
};

/**
 * Seconds as minutes.
 *
 * @param {MoneyPuckRow} row Row.
 * @param {string} key Column in seconds.
 * @returns {number | undefined} Minutes.
 */
const minutes = (row: MoneyPuckRow, key: string): number | undefined => {
  const seconds = num(
    row,
    key,
  );

  return seconds === undefined ? undefined : seconds / 60;
};

/**
 * Metrics per category, by output name.
 */
const METRICS: Record<Category, Record<string, Metric>> = {
  skater: {
    gamesPlayed: (row: MoneyPuckRow): number | undefined => (num(row, 'games_played')),
    iceTimeMinutes: (row: MoneyPuckRow): number | undefined => (minutes(row, 'icetime')),
    gameScore: (row: MoneyPuckRow): number | undefined => (num(row, 'gameScore')),
    goals: (row: MoneyPuckRow): number | undefined => (num(row, 'I_F_goals')),
    points: (row: MoneyPuckRow): number | undefined => (num(row, 'I_F_points')),
    xGoals: (row: MoneyPuckRow): number | undefined => (num(row, 'I_F_xGoals')),
    goalsAboveExpected: (row: MoneyPuckRow): number | undefined => (diff(row, 'I_F_goals', 'I_F_xGoals')),
    shotsOnGoal: (row: MoneyPuckRow): number | undefined => (num(row, 'I_F_shotsOnGoal')),
    shotAttempts: (row: MoneyPuckRow): number | undefined => (num(row, 'I_F_shotAttempts')),
    highDangerShots: (row: MoneyPuckRow): number | undefined => (num(row, 'I_F_highDangerShots')),
    highDangerGoals: (row: MoneyPuckRow): number | undefined => (num(row, 'I_F_highDangerGoals')),
    onIceXGoalsPct: (row: MoneyPuckRow): number | undefined => (num(row, 'onIce_xGoalsPercentage')),
    onIceCorsiPct: (row: MoneyPuckRow): number | undefined => (num(row, 'onIce_corsiPercentage')),
    onIceFenwickPct: (row: MoneyPuckRow): number | undefined => (num(row, 'onIce_fenwickPercentage')),
  },
  goalie: {
    gamesPlayed: (row: MoneyPuckRow): number | undefined => (num(row, 'games_played')),
    iceTimeMinutes: (row: MoneyPuckRow): number | undefined => (minutes(row, 'icetime')),
    shotsOnGoal: (row: MoneyPuckRow): number | undefined => (num(row, 'ongoal')),
    goalsAllowed: (row: MoneyPuckRow): number | undefined => (num(row, 'goals')),
    xGoalsAllowed: (row: MoneyPuckRow): number | undefined => (num(row, 'xGoals')),
    goalsSavedAboveExpected: (row: MoneyPuckRow): number | undefined => (diff(row, 'xGoals', 'goals')),
    savePct: (row: MoneyPuckRow): number | undefined => {
      const shots = num(row, 'ongoal');

      return shots ? 1 - ((num(row, 'goals') ?? 0) / shots) : undefined;
    },
    highDangerShots: (row: MoneyPuckRow): number | undefined => (num(row, 'highDangerShots')),
    highDangerGoalsAllowed: (row: MoneyPuckRow): number | undefined => (num(row, 'highDangerGoals')),
  },
  team: {
    gamesPlayed: (row: MoneyPuckRow): number | undefined => (num(row, 'games_played')),
    xGoalsPct: (row: MoneyPuckRow): number | undefined => (num(row, 'xGoalsPercentage')),
    corsiPct: (row: MoneyPuckRow): number | undefined => (num(row, 'corsiPercentage')),
    fenwickPct: (row: MoneyPuckRow): number | undefined => (num(row, 'fenwickPercentage')),
    goalsFor: (row: MoneyPuckRow): number | undefined => (num(row, 'goalsFor')),
    goalsAgainst: (row: MoneyPuckRow): number | undefined => (num(row, 'goalsAgainst')),
    xGoalsFor: (row: MoneyPuckRow): number | undefined => (num(row, 'xGoalsFor')),
    xGoalsAgainst: (row: MoneyPuckRow): number | undefined => (num(row, 'xGoalsAgainst')),
    highDangerShotsFor: (row: MoneyPuckRow): number | undefined => (num(row, 'highDangerShotsFor')),
    highDangerShotsAgainst: (row: MoneyPuckRow): number | undefined => (num(row, 'highDangerShotsAgainst')),
  },
  line: {
    gamesPlayed: (row: MoneyPuckRow): number | undefined => (num(row, 'games_played')),
    iceTimeMinutes: (row: MoneyPuckRow): number | undefined => (minutes(row, 'icetime')),
    xGoalsPct: (row: MoneyPuckRow): number | undefined => (num(row, 'xGoalsPercentage')),
    corsiPct: (row: MoneyPuckRow): number | undefined => (num(row, 'corsiPercentage')),
    goalsFor: (row: MoneyPuckRow): number | undefined => (num(row, 'goalsFor')),
    goalsAgainst: (row: MoneyPuckRow): number | undefined => (num(row, 'goalsAgainst')),
    xGoalsFor: (row: MoneyPuckRow): number | undefined => (num(row, 'xGoalsFor')),
    xGoalsAgainst: (row: MoneyPuckRow): number | undefined => (num(row, 'xGoalsAgainst')),
  },
};

/**
 * Default sort per category.
 */
const DEFAULT_SORT: Record<Category, string> = {
  skater: 'gameScore',
  goalie: 'goalsSavedAboveExpected',
  team: 'xGoalsPct',
  line: 'iceTimeMinutes',
};

/**
 * MoneyPuck file per category.
 */
const FILES: Record<Category, MoneyPuckFile> = {
  skater: 'skaters',
  goalie: 'goalies',
  team: 'teams',
  line: 'lines',
};

/**
 * Input for `get_advanced_stats`.
 */
const Input = z.object({
  category: z.enum([
    'skater',
    'goalie',
    'team',
    'line',
  ]).describe('skater, goalie, team, or line (forward lines and defense pairs, 5-on-5 only).'),
  season: ToolInputs.season(),
  gameType: ToolInputs.gameType(),
  situation: z.enum([
    'all',
    '5on5',
    '5on4',
    '4on5',
    'other',
  ])
    .default('all')
    .describe('Game state: all (default), 5on5, 5on4 (power play), 4on5 (penalty kill) or other. Lines are 5on5 only.'),
  player: ToolInputs.player().optional()
    .describe('Only this player (for line, the lines they play on).'),
  team: ToolInputs.team('Only this team').optional(),
  sort: z.string()
    .optional()
    .describe(`Metric to rank by. Skater: ${Object.keys(METRICS.skater).join(', ')}. Goalie: ${Object.keys(METRICS.goalie).join(', ')}. Team: ${Object.keys(METRICS.team).join(', ')}. Line: ${Object.keys(METRICS.line).join(', ')}. Defaults: skater gameScore, goalie goalsSavedAboveExpected, team xGoalsPct, line iceTimeMinutes.`),
  order: z.enum([
    'desc',
    'asc',
  ])
    .default('desc')
    .describe('desc (highest first, default) or asc.'),
  minIceTime: z.number()
    .min(0)
    .optional()
    .describe('Minimum minutes played, for players and lines. Defaults to 100 (20 for lines) when ranking by a percentage, otherwise 0.'),
  limit: z.number()
    .int()
    .min(1)
    .max(50)
    .default(10)
    .describe('How many to return, 1 to 50. Default 10.'),
});

/**
 * Output of `get_advanced_stats`.
 */
const Output = z.object({
  source: z.string(),
  category: z.string(),
  season: z.string(),
  gameType: z.string(),
  situation: z.string(),
  sort: z.string(),
  totalMatching: z.number(),
  rows: z.array(z.object({
    rank: z.number(),
    playerId: z.number().optional(),
    name: z.string(),
    team: z.string(),
    position: z.string().optional(),
    stats: z.record(
      z.string(),
      z.number(),
    ).describe('Percentages are fractions (0.55 = 55%). xGoals are expected goals from shot quality.'),
  })),
});

/**
 * Advanced stats from MoneyPuck: expected goals, shot quality, Corsi and line combinations.
 */
export class GetAdvancedStatsTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Length of an NHL player ID; line IDs concatenate them.
   */
  private static readonly ID_LENGTH = 7;

  /**
   * Tool name.
   */
  readonly name = 'get_advanced_stats';

  /**
   * Tool title.
   */
  readonly title = 'Advanced stats (MoneyPuck)';

  /**
   * Tool description.
   */
  readonly description = 'Advanced analytics from MoneyPuck.com: expected goals (xG), goals above expected, game score, high-danger chances, Corsi and Fenwick shares, goalie goals saved above expected, and forward line and defense pair combinations with their results. Rank or filter by player, team, situation (5on5, power play, penalty kill). Use for "best 5-on-5 xG% teams", "goalies with the most goals saved above expected", "what lines do the Leafs use", "McDavid\'s expected goals". Credit MoneyPuck.com when showing this data.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Loads the MoneyPuck file, filters, ranks and trims.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The ranked rows.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      moneyPuck,
      players,
      seasons,
      teams,
    } = call.services;
    const metrics = METRICS[input.category];
    const sort = input.sort ?? DEFAULT_SORT[input.category];
    const metric = metrics[sort];
    if (!metric) {
      throw new ResolveError(`Unknown ${input.category} metric "${sort}". Use one of: ${Object.keys(metrics).join(', ')}.`);
    }

    const [
      season,
      current,
      team,
      match,
    ] = await Promise.all([
      seasons.resolve(input.season),
      seasons.current(),
      input.team ? teams.resolve(input.team) : undefined,
      input.player ? players.resolveMatch(input.player) : undefined,
    ]);

    if (match?.alsoMatched.length) {
      call.note(PlayerResolver.alsoMatchedNote(
        input.player!,
        match.alsoMatched,
      ));
    }

    const situation = input.category === 'line' ? '5on5' : input.situation;
    if (situation !== input.situation) {
      call.note('MoneyPuck has line data for 5-on-5 only, so situation was set to 5on5.');
    }

    const response = await moneyPuck.seasonSummary(
      Math.floor(season / 10000),
      input.gameType === 'playoffs' ? 'playoffs' : 'regular',
      FILES[input.category],
      season < current,
    ).catch((error: unknown): never => {
      throw new ResolveError(`MoneyPuck has no ${input.gameType} ${input.category} data for ${SeasonResolver.label(season)}. ${error instanceof Error ? error.message : ''}`.trim());
    });
    const rows = call.data(response);
    const percentage = sort.endsWith('Pct');
    const minIce = input.category === 'team' ? 0 : (input.minIceTime ?? (percentage && !match ? (input.category === 'line' ? 20 : 100) : 0)) * 60;
    const matching = rows.filter((row: MoneyPuckRow): boolean => (row.situation === situation
      && (!team || row.team === team.abbrev)
      && (!match || GetAdvancedStatsTool.involves(
        row,
        input.category,
        match.playerId,
      ))
      && (num(row, 'icetime') ?? 0) >= minIce))
      .filter((row: MoneyPuckRow): boolean => (metric(row) !== undefined))
      .sort((a: MoneyPuckRow, b: MoneyPuckRow): number => ((metric(b)! - metric(a)!) * (input.order === 'desc' ? 1 : -1)));

    if (!matching.length) {
      call.note(`No ${input.category} rows match those filters in MoneyPuck's ${SeasonResolver.label(season)} ${input.gameType} data${minIce ? ` with at least ${minIce / 60} minutes` : ''}.`);
    }

    return {
      source: MoneyPuckApi.CREDIT,
      category: input.category,
      season: SeasonResolver.label(season),
      gameType: input.gameType,
      situation,
      sort,
      totalMatching: matching.length,
      rows: matching.slice(
        0,
        input.limit,
      ).map((row: MoneyPuckRow, index: number): z.infer<typeof Output>['rows'][number] => {
        const stats: Record<string, number> = {};

        for (const [name, read] of Object.entries(metrics)) {
          const value = StatFormat.round(read(row));

          if (value !== undefined) {
            stats[name] = value;
          }
        }

        return {
          rank: index + 1,
          playerId: input.category === 'skater' || input.category === 'goalie' ? num(
            row,
            'playerId',
          ) : undefined,
          name: String(row.name),
          team: String(row.team),
          position: input.category === 'team' ? undefined : String(row.position),
          stats,
        };
      }),
    };
  }

  /**
   * Whether a row belongs to a player: their own row, or a line they are on.
   *
   * @param {MoneyPuckRow} row Row.
   * @param {Category} category Category.
   * @param {number} playerId Player ID.
   * @returns {boolean} True when the player is in the row.
   */
  private static involves(
    row: MoneyPuckRow,
    category: Category,
    playerId: number,
  ): boolean {
    if (category === 'line') {
      const ids: string[] = String(row.lineId).match(new RegExp(`.{${GetAdvancedStatsTool.ID_LENGTH}}`, 'g')) ?? [];

      return ids.includes(String(playerId));
    }

    return num(
      row,
      'playerId',
    ) === playerId;
  }
}
