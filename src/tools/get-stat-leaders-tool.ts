// Packages
import { z } from 'zod';

// Local Imports
import { SeasonResolver } from '../resolve/season-resolver';
import { ResolveError } from '../resolve/resolve-error';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type { CayenneCondition } from '../nhl/cayenne-query-builder';
import type { StatsTeam } from '../nhl/schemas/league-schemas';
import type { TeamInfo } from '../resolve/team-resolver';
import type { StatsEntity } from '../nhl/stats-api';
import type { ToolCall } from './tool-call';

/**
 * How a stat is fetched and shown.
 */
interface StatDefinition {
  /**
   * Stats API report that has the field.
   */
  report: string;

  /**
   * Field name in the report.
   */
  property: string;

  /**
   * Whether the stat is a rate that needs a games-played minimum to be meaningful.
   */
  rate: boolean;

  /**
   * Natural sort order; ASC for stats where lower is better.
   */
  direction: 'ASC' | 'DESC';

  /**
   * How to format the value.
   */
  format: 'number' | 'decimal' | 'toi';
}

/**
 * Builds a stat definition.
 *
 * @param {string} report Stats API report.
 * @param {string} property Field name.
 * @param {Partial<StatDefinition>} [overrides = {}] Non-default settings.
 * @returns {StatDefinition} The definition.
 */
const stat = (
  report: string,
  property: string,
  overrides: Partial<StatDefinition> = {},
): StatDefinition => ({
  report,
  property,
  rate: false,
  direction: 'DESC',
  format: 'number',
  ...overrides,
});

/**
 * Rate stats shown as decimals.
 */
const RATE: Partial<StatDefinition> = {
  rate: true,
  format: 'decimal',
};

/**
 * Per-game ice time shown as m:ss.
 */
const TOI: Partial<StatDefinition> = {
  rate: true,
  format: 'toi',
};

/**
 * Supported stats by category.
 */
const CATALOG: Record<StatsEntity, Record<string, StatDefinition>> = {
  skater: {
    points: stat(
      'summary',
      'points',
    ),
    goals: stat(
      'summary',
      'goals',
    ),
    assists: stat(
      'summary',
      'assists',
    ),
    plusMinus: stat(
      'summary',
      'plusMinus',
    ),
    penaltyMinutes: stat(
      'summary',
      'penaltyMinutes',
    ),
    powerPlayGoals: stat(
      'summary',
      'ppGoals',
    ),
    powerPlayPoints: stat(
      'summary',
      'ppPoints',
    ),
    shorthandedGoals: stat(
      'summary',
      'shGoals',
    ),
    gameWinningGoals: stat(
      'summary',
      'gameWinningGoals',
    ),
    overtimeGoals: stat(
      'summary',
      'otGoals',
    ),
    evenStrengthGoals: stat(
      'summary',
      'evGoals',
    ),
    shots: stat(
      'summary',
      'shots',
    ),
    shootingPct: stat(
      'summary',
      'shootingPct',
      RATE,
    ),
    pointsPerGame: stat(
      'summary',
      'pointsPerGame',
      RATE,
    ),
    faceoffPct: stat(
      'summary',
      'faceoffWinPct',
      RATE,
    ),
    timeOnIcePerGame: stat(
      'summary',
      'timeOnIcePerGame',
      TOI,
    ),
    powerPlayToiPerGame: stat(
      'timeonice',
      'ppTimeOnIcePerGame',
      TOI,
    ),
    shorthandedToiPerGame: stat(
      'timeonice',
      'shTimeOnIcePerGame',
      TOI,
    ),
    hits: stat(
      'realtime',
      'hits',
    ),
    blockedShots: stat(
      'realtime',
      'blockedShots',
    ),
    takeaways: stat(
      'realtime',
      'takeaways',
    ),
    giveaways: stat(
      'realtime',
      'giveaways',
    ),
  },
  goalie: {
    wins: stat(
      'summary',
      'wins',
    ),
    savePct: stat(
      'summary',
      'savePct',
      RATE,
    ),
    goalsAgainstAverage: stat(
      'summary',
      'goalsAgainstAverage',
      {
        ...RATE,
        direction: 'ASC',
      },
    ),
    shutouts: stat(
      'summary',
      'shutouts',
    ),
    saves: stat(
      'summary',
      'saves',
    ),
    shotsAgainst: stat(
      'summary',
      'shotsAgainst',
    ),
    gamesPlayed: stat(
      'summary',
      'gamesPlayed',
    ),
  },
  team: {
    points: stat(
      'summary',
      'points',
    ),
    wins: stat(
      'summary',
      'wins',
    ),
    pointPct: stat(
      'summary',
      'pointPct',
      {
        format: 'decimal',
      },
    ),
    goalsForPerGame: stat(
      'summary',
      'goalsForPerGame',
      {
        format: 'decimal',
      },
    ),
    goalsAgainstPerGame: stat(
      'summary',
      'goalsAgainstPerGame',
      {
        format: 'decimal',
        direction: 'ASC',
      },
    ),
    powerPlayPct: stat(
      'summary',
      'powerPlayPct',
      {
        format: 'decimal',
      },
    ),
    penaltyKillPct: stat(
      'summary',
      'penaltyKillPct',
      {
        format: 'decimal',
      },
    ),
    shotsForPerGame: stat(
      'summary',
      'shotsForPerGame',
      {
        format: 'decimal',
      },
    ),
    shotsAgainstPerGame: stat(
      'summary',
      'shotsAgainstPerGame',
      {
        format: 'decimal',
        direction: 'ASC',
      },
    ),
    faceoffPct: stat(
      'summary',
      'faceoffWinPct',
      {
        format: 'decimal',
      },
    ),
  },
};

/**
 * Context fields shown next to the leading value, by category.
 */
const CONTEXT: Record<StatsEntity, string[]> = {
  skater: [
    'gamesPlayed',
    'goals',
    'assists',
    'points',
  ],
  goalie: [
    'gamesPlayed',
    'wins',
    'savePct',
    'goalsAgainstAverage',
  ],
  team: [
    'gamesPlayed',
    'wins',
    'losses',
    'otLosses',
    'points',
  ],
};

/**
 * Default games-played minimum for rate stats.
 */
const DEFAULT_RATE_MINIMUM = 10;

/**
 * Input for `get_stat_leaders`.
 */
const Input = z.object({
  category: z.enum([
    'skater',
    'goalie',
    'team',
  ]).describe('What to rank.'),
  stat: z.string()
    .min(1)
    .describe(`Stat to rank by. Skater: ${Object.keys(CATALOG.skater).join(', ')}. Goalie: ${Object.keys(CATALOG.goalie).join(', ')}. Team: ${Object.keys(CATALOG.team).join(', ')}.`),
  season: ToolInputs.season(),
  gameType: ToolInputs.gameType(),
  position: z.enum([
    'F',
    'C',
    'L',
    'R',
    'D',
  ])
    .optional()
    .describe('Skaters only: F (all forwards), C, L, R or D.'),
  team: ToolInputs.team('Skaters and goalies: limit to players on this team. Teams: show where this team ranks').optional(),
  nationality: z.string()
    .regex(/^[A-Za-z]{3}$/)
    .optional()
    .describe('Skaters and goalies only: three-letter country code, e.g. CAN, USA, SWE, FIN.'),
  minGames: z.number()
    .int()
    .min(0)
    .optional()
    .describe(`Minimum games played. Defaults to ${DEFAULT_RATE_MINIMUM} for rate stats (percentages, per-game and ice time) and for order "worst", otherwise 0.`),
  order: z.enum([
    'best',
    'worst',
  ])
    .default('best')
    .describe('best (default) or worst. Lower is better for goalsAgainstAverage, goalsAgainstPerGame and shotsAgainstPerGame.'),
  limit: z.number()
    .int()
    .min(1)
    .max(50)
    .default(10)
    .describe('How many to return, 1 to 50. Default 10.'),
});

/**
 * Output of `get_stat_leaders`.
 */
const Output = z.object({
  category: z.string(),
  stat: z.string(),
  season: z.string(),
  gameType: z.string(),
  minGames: z.number(),
  totalMatching: z.number(),
  leaders: z.array(z.object({
    rank: z.number(),
    id: z.number().describe('Player ID, or team ID for teams.'),
    name: z.string(),
    team: z.string()
      .optional()
      .describe('Team abbreviation; comma-separated if the player was traded.'),
    position: z.string().optional(),
    value: z.union([
      z.number(),
      z.string(),
    ]).describe('The ranked stat. Percentages are fractions (0.915 = 91.5%); ice time is m:ss.'),
    context: z.record(
      z.string(),
      z.number(),
    ),
  })),
});

/**
 * League-wide leaderboards from the NHL stats API.
 */
export class GetStatLeadersTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_stat_leaders';

  /**
   * Tool title.
   */
  readonly title = 'Stat leaders';

  /**
   * Tool description.
   */
  readonly description = 'League-wide NHL leaderboards for skaters, goalies or teams, ranked by one stat (see `stat` for the full list: points, goals, shootingPct, timeOnIcePerGame, powerPlayToiPerGame, hits, savePct, goalsAgainstAverage, powerPlayPct and more). Filters: season, gameType, position (F/C/L/R/D), team, nationality, minGames. Use for "top 10 defensemen by ice time", "best save percentage this season", "most hits by Canadian forwards".';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Rows to fetch when ranking one team against the league.
   */
  private static readonly ALL_TEAMS = 50;

  /**
   * Builds the stats query and trims the rows.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The leaderboard.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      seasons,
      stats,
      teams,
    } = call.services;
    const definition = CATALOG[input.category][input.stat];
    if (!definition) {
      throw new ResolveError(`Unknown ${input.category} stat "${input.stat}". Use one of: ${Object.keys(CATALOG[input.category]).join(', ')}.`);
    }

    const season = await seasons.resolve(input.season);
    const team = input.team ? await teams.resolve(input.team) : undefined;
    const minGames = input.minGames ?? ((definition.rate || input.order === 'worst') && input.category !== 'team' ? DEFAULT_RATE_MINIMUM : 0);
    const direction = input.order === 'best' ? definition.direction : (definition.direction === 'ASC' ? 'DESC' : 'ASC');
    const idProperty = input.category === 'team' ? 'teamId' : 'playerId';
    const teamRank = input.category === 'team' && team !== undefined;

    for (const ignored of GetStatLeadersTool.ignoredFilters(input)) {
      call.note(`${ignored} doesn't apply to ${input.category} leaderboards and was ignored.`);
    }

    const response = call.data(await stats.report(
      input.category,
      definition.report,
      {
        conditions: GetStatLeadersTool.conditions(
          input,
          season,
          team,
        ),
        factConditions: minGames > 0 ? [
          {
            property: 'gamesPlayed',
            operator: '>=',
            value: minGames,
          },
        ] : [],
        sort: [
          {
            property: definition.property,
            direction,
          },
          {
            property: 'gamesPlayed',
            direction: 'DESC',
          },
          {
            property: idProperty,
            direction: 'ASC',
          },
        ],
        limit: teamRank ? GetStatLeadersTool.ALL_TEAMS : input.limit,
      },
    ));
    const abbrevs = input.category === 'team' ? GetStatLeadersTool.abbrevsById(call.data(await stats.teams())) : undefined;
    let leaders = response.data.map((row: Record<string, unknown>, index: number): z.infer<typeof Output>['leaders'][number] => {
      const name = String(row.skaterFullName ?? row.goalieFullName ?? row.teamFullName ?? '');

      return {
        rank: index + 1,
        id: Number(row[idProperty]),
        name,
        team: typeof row.teamAbbrevs === 'string' ? row.teamAbbrevs : abbrevs?.get(Number(row.teamId)),
        position: typeof row.positionCode === 'string' ? row.positionCode : undefined,
        value: GetStatLeadersTool.value(
          row[definition.property],
          definition,
        ),
        context: GetStatLeadersTool.context(
          row,
          CONTEXT[input.category],
        ),
      };
    });

    if (teamRank) {
      leaders = leaders.filter((leader: z.infer<typeof Output>['leaders'][number]): boolean => (leader.team === team.abbrev));
      call.note(leaders.length ? `Showing where ${team.abbrev} ranks among all ${response.total} teams.` : `${team.abbrev} has no ${input.gameType} stats in ${SeasonResolver.label(season)}.`);
    }

    return {
      category: input.category,
      stat: input.stat,
      season: SeasonResolver.label(season),
      gameType: input.gameType,
      minGames,
      totalMatching: response.total,
      leaders,
    };
  }

  /**
   * Names the filters that don't apply to the requested category.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @returns {string[]} Ignored filter descriptions.
   */
  private static ignoredFilters(input: z.infer<typeof Input>): string[] {
    const ignored: string[] = [];

    if (input.position && input.category !== 'skater') {
      ignored.push(`position "${input.position}"`);
    }

    if (input.nationality && input.category === 'team') {
      ignored.push(`nationality "${input.nationality}"`);
    }

    return ignored;
  }

  /**
   * Builds row filters.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {number} season Season ID.
   * @param {TeamInfo | undefined} team Team filter.
   * @returns {CayenneCondition[]} Conditions for `cayenneExp`.
   */
  private static conditions(
    input: z.infer<typeof Input>,
    season: number,
    team: TeamInfo | undefined,
  ): CayenneCondition[] {
    const conditions: CayenneCondition[] = [
      {
        property: 'seasonId',
        operator: '=',
        value: season,
      },
      {
        property: 'gameTypeId',
        operator: '=',
        value: ToolInputs.gameTypeCode(input.gameType),
      },
    ];

    if (input.category === 'team') {
      return conditions;
    }

    if (input.position && input.category === 'skater') {
      conditions.push(input.position === 'F' ? {
        property: 'positionCode',
        operator: 'in',
        value: [
          'C',
          'L',
          'R',
        ],
      } : {
        property: 'positionCode',
        operator: '=',
        value: input.position,
      });
    }

    if (team) {
      conditions.push({
        property: 'teamAbbrevs',
        operator: 'like',
        value: `%${team.abbrev}%`,
      });
    }

    if (input.nationality) {
      conditions.push({
        property: 'nationalityCode',
        operator: '=',
        value: input.nationality.toUpperCase(),
      });
    }

    return conditions;
  }

  /**
   * Formats the ranked value.
   *
   * @param {unknown} raw Value from the stats API.
   * @param {StatDefinition} definition How to format it.
   * @returns {number | string} The formatted value.
   */
  private static value(
    raw: unknown,
    definition: StatDefinition,
  ): number | string {
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      return 0;
    }

    if (definition.format === 'toi') {
      return StatFormat.toi(value)!;
    }

    return definition.format === 'decimal' ? StatFormat.round(value)! : value;
  }

  /**
   * Picks numeric context fields from a row.
   *
   * @param {Record<string, unknown>} row Stats API row.
   * @param {string[]} fields Fields to keep.
   * @returns {Record<string, number>} The fields that are numbers.
   */
  private static context(
    row: Record<string, unknown>,
    fields: string[],
  ): Record<string, number> {
    const context: Record<string, number> = {};

    for (const field of fields) {
      const value = row[field];

      if (typeof value === 'number') {
        context[field] = StatFormat.round(value)!;
      }
    }

    return context;
  }

  /**
   * Maps team IDs to abbreviations. IDs survive renames, unlike names (Utah Hockey Club and Utah Mammoth are both UTA).
   *
   * @param {StatsTeam[]} teams Every franchise entry.
   * @returns {Map<number, string>} ID to abbreviation.
   */
  private static abbrevsById(teams: StatsTeam[]): Map<number, string> {
    return new Map(teams.map((team: StatsTeam): [number, string] => ([
      team.id,
      team.triCode,
    ])));
  }
}
