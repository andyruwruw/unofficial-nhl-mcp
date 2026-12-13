// Packages
import { z } from 'zod';

// Local Imports
import { SeasonResolver } from '../resolve/season-resolver';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type {
  LeadersResponse,
  LeaderRow,
} from '../nhl/schemas/league-schemas';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_league_leaders`.
 */
const Input = z.object({
  season: ToolInputs.season(),
  gameType: ToolInputs.gameType(),
  group: z.enum([
    'both',
    'skaters',
    'goalies',
  ])
    .default('both')
    .describe('skaters, goalies or both (default).'),
  limit: z.number()
    .int()
    .min(1)
    .max(20)
    .default(5)
    .describe('Players per category, 1 to 20. Default 5.'),
});

/**
 * One leader.
 */
const LeaderOutput = z.object({
  rank: z.number(),
  playerId: z.number(),
  name: z.string(),
  team: z.string().optional(),
  position: z.string().optional(),
  value: z.union([
    z.number(),
    z.string(),
  ]),
});

/**
 * Leaders by category.
 */
const Categories = z.record(
  z.string(),
  z.array(LeaderOutput),
);

/**
 * Output of `get_league_leaders`.
 */
const Output = z.object({
  season: z.string(),
  gameType: z.string(),
  skaters: Categories.optional(),
  goalies: Categories.optional(),
});

/**
 * The NHL's own leaders snapshot: the top players in every standard category in one call.
 */
export class GetLeagueLeadersTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Readable names for the NHL's category keys.
   */
  private static readonly CATEGORY_NAMES: Readonly<Record<string, string>> = {
    goalsPp: 'powerPlayGoals',
    goalsSh: 'shorthandedGoals',
    faceoffLeaders: 'faceoffPct',
    penaltyMins: 'penaltyMinutes',
    toi: 'timeOnIcePerGame',
    savePctg: 'savePct',
  };

  /**
   * Tool name.
   */
  readonly name = 'get_league_leaders';

  /**
   * Tool title.
   */
  readonly title = 'League leaders snapshot';

  /**
   * Tool description.
   */
  readonly description = 'The NHL\'s leaders in every standard category at once: skaters (points, goals, assists, plus-minus, power play and shorthanded goals, penalty minutes, faceoff %, ice time) and goalies (wins, save %, GAA, shutouts). Use for "who leads the league" overviews. For one stat with filters (position, team, nationality, minimum games) or more categories, use get_stat_leaders. Optional: season, gameType, group, limit.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches skater and goalie leaders.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} Leaders by category.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      seasons,
      web,
    } = call.services;
    const season = await seasons.resolve(input.season);
    const gameType = ToolInputs.gameTypeCode(input.gameType);
    const fetch = async (entity: 'skater' | 'goalie'): Promise<z.infer<typeof Categories>> => (GetLeagueLeadersTool.categories(call.data(await web.leaders(
      entity,
      season,
      gameType,
      input.limit,
    ))));
    const [
      skaters,
      goalies,
    ] = await Promise.all([
      input.group === 'goalies' ? undefined : fetch('skater'),
      input.group === 'skaters' ? undefined : fetch('goalie'),
    ]);

    if (Object.values({
      ...skaters,
      ...goalies,
    }).every((rows: z.infer<typeof LeaderOutput>[]): boolean => (rows.length === 0))) {
      call.note(`The NHL has no ${input.gameType} leaders for ${SeasonResolver.label(season)}.`);
    }

    return {
      season: SeasonResolver.label(season),
      gameType: input.gameType,
      skaters,
      goalies,
    };
  }

  /**
   * Trims every category.
   *
   * @param {LeadersResponse} response NHL leaders.
   * @returns {z.infer<typeof Categories>} Leaders by readable category name.
   */
  private static categories(response: LeadersResponse): z.infer<typeof Categories> {
    const categories: z.infer<typeof Categories> = {};

    for (const [key, rows] of Object.entries(response)) {
      categories[GetLeagueLeadersTool.CATEGORY_NAMES[key] ?? key] = rows.map((row: LeaderRow, index: number): z.infer<typeof LeaderOutput> => ({
        rank: index + 1,
        playerId: row.id,
        name: StatFormat.name(
          row.firstName,
          row.lastName,
        ),
        team: row.teamAbbrev,
        position: row.position,
        value: key === 'toi' ? StatFormat.toi(row.value)! : StatFormat.round(row.value)!,
      }));
    }

    return categories;
  }
}
