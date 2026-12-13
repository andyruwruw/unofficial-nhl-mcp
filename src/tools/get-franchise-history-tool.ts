// Packages
import { z } from 'zod';

// Local Imports
import { SeasonResolver } from '../resolve/season-resolver';
import { ResolveError } from '../resolve/resolve-error';
import { ToolInputs } from './format/tool-inputs';
import { HtmlText } from './format/html-text';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type {
  FranchiseTeamTotals,
  SkaterCareer,
  GoalieCareer,
} from '../nhl/schemas/records-schemas';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_franchise_history`.
 */
const Input = z.object({
  team: ToolInputs.team('Team, current or historical (e.g. Hartford Whalers)'),
  leaders: z.number()
    .int()
    .min(0)
    .max(25)
    .default(10)
    .describe('How many all-time franchise scoring leaders to list, 0 to 25. Default 10. Goalies get half as many.'),
});

/**
 * All-time totals for one game type.
 */
const Totals = z.object({
  gamesPlayed: z.number(),
  wins: z.number(),
  losses: z.number(),
  ties: z.number().optional(),
  overtimeLosses: z.number().optional(),
  points: z.number().optional(),
  goalsFor: z.number(),
  goalsAgainst: z.number(),
});

/**
 * Output of `get_franchise_history`.
 */
const Output = z.object({
  franchiseId: z.number(),
  team: z.string(),
  name: z.string(),
  firstSeason: z.string(),
  active: z.boolean(),
  names: z.array(z.object({
    abbrev: z.string(),
    name: z.string(),
    firstSeason: z.string(),
    lastSeason: z.string().optional(),
  })).describe('Every name the franchise has played under, oldest first.'),
  stanleyCups: z.number(),
  regularSeason: Totals,
  playoffs: Totals.extend({
    seasons: z.number().optional(),
    seriesWins: z.number().optional(),
    seriesLosses: z.number().optional(),
  }).optional(),
  captains: z.array(z.string()),
  coaches: z.array(z.string()),
  generalManagers: z.array(z.string()),
  retiredNumbers: z.array(z.string()),
  topScorers: z.array(z.object({
    playerId: z.number(),
    name: z.string(),
    position: z.string().optional(),
    seasons: z.string().optional(),
    gamesPlayed: z.number(),
    goals: z.number(),
    assists: z.number(),
    points: z.number(),
  })),
  topGoalies: z.array(z.object({
    playerId: z.number(),
    name: z.string(),
    seasons: z.string().optional(),
    gamesPlayed: z.number(),
    wins: z.number().optional(),
    shutouts: z.number().optional(),
    goalsAgainstAverage: z.number().optional(),
  })),
});

/**
 * A franchise's history from the NHL records site: names, all-time record, Stanley Cups, captains, coaches, general managers, retired numbers and career leaders.
 */
export class GetFranchiseHistoryTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_franchise_history';

  /**
   * Tool title.
   */
  readonly title = 'Franchise history';

  /**
   * Tool description.
   */
  readonly description = 'History of an NHL franchise from the NHL records site: every team name it has used, all-time regular season and playoff record, Stanley Cups, playoff series record, captains, head coaches and general managers (newest first, with dates), retired numbers, and all-time franchise leaders in points and goalie wins. Accepts current or former teams (e.g. Hartford Whalers maps to the Carolina franchise). Use for "how many Cups have the Leafs won", "who were the Oilers captains", "Canadiens all-time leading scorer". Optional: leaders.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches and combines the franchise records.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The history.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      records,
      teams,
    } = call.services;
    const team = await teams.resolve(input.team);
    const totals = call.data(await records.franchiseTeamTotals());
    const franchiseId = totals.find((row: FranchiseTeamTotals): boolean => (row.triCode === team.abbrev))?.franchiseId;
    if (franchiseId === undefined) {
      throw new ResolveError(`The NHL records site has no franchise for ${team.abbrev}.`);
    }

    const rows = totals.filter((row: FranchiseTeamTotals): boolean => (row.franchiseId === franchiseId));
    const regular = rows.filter((row: FranchiseTeamTotals): boolean => (row.gameTypeId === 2));
    const playoffs = rows.filter((row: FranchiseTeamTotals): boolean => (row.gameTypeId === 3));
    const current = [...regular].sort((a: FranchiseTeamTotals, b: FranchiseTeamTotals): number => (Number(b.activeTeam) - Number(a.activeTeam) || (b.lastSeasonId ?? Infinity) - (a.lastSeasonId ?? Infinity)))[0]!;
    const [
      details,
      scorers,
      goalies,
    ] = await Promise.all([
      records.franchiseDetails(),
      input.leaders ? records.skaterCareers(
        franchiseId,
        input.leaders,
      ) : undefined,
      input.leaders ? records.goalieCareers(
        franchiseId,
        Math.ceil(input.leaders / 2),
      ) : undefined,
    ]);
    const detail = call.data(details).find((candidate: { id: number }): boolean => (candidate.id === franchiseId));

    return {
      franchiseId,
      team: current.triCode,
      name: current.teamName,
      firstSeason: SeasonResolver.label(Math.min(...rows.map((row: FranchiseTeamTotals): number => (row.firstSeasonId)))),
      active: rows.some((row: FranchiseTeamTotals): boolean => (row.activeTeam)),
      names: [...regular].sort((a: FranchiseTeamTotals, b: FranchiseTeamTotals): number => (a.firstSeasonId - b.firstSeasonId))
        .map((row: FranchiseTeamTotals): z.infer<typeof Output>['names'][number] => ({
          abbrev: row.triCode,
          name: row.teamName,
          firstSeason: SeasonResolver.label(row.firstSeasonId),
          lastSeason: row.lastSeasonId ? SeasonResolver.label(row.lastSeasonId) : undefined,
        })),
      stanleyCups: GetFranchiseHistoryTool.sum(
        regular,
        'cups',
      ),
      regularSeason: GetFranchiseHistoryTool.totals(regular),
      playoffs: playoffs.length ? {
        ...GetFranchiseHistoryTool.totals(playoffs),
        points: undefined,
        seasons: GetFranchiseHistoryTool.sum(
          playoffs,
          'playoffSeasons',
        ),
        seriesWins: GetFranchiseHistoryTool.sum(
          playoffs,
          'seriesWins',
        ),
        seriesLosses: GetFranchiseHistoryTool.sum(
          playoffs,
          'seriesLosses',
        ),
      } : undefined,
      captains: HtmlText.items(detail?.captainHistory),
      coaches: HtmlText.items(detail?.coachingHistory),
      generalManagers: HtmlText.items(detail?.generalManagerHistory),
      retiredNumbers: HtmlText.items(detail?.retiredNumbersSummary),
      topScorers: (scorers ? call.data(scorers) : []).map((skater: SkaterCareer): z.infer<typeof Output>['topScorers'][number] => ({
        playerId: skater.playerId,
        name: `${skater.firstName} ${skater.lastName}`,
        position: skater.positionCode ?? undefined,
        seasons: GetFranchiseHistoryTool.span(
          skater.firstSeasonForGameType,
          skater.lastSeasonForGameType,
        ),
        gamesPlayed: skater.gamesPlayed,
        goals: skater.goals,
        assists: skater.assists,
        points: skater.points,
      })),
      topGoalies: (goalies ? call.data(goalies) : []).map((goalie: GoalieCareer): z.infer<typeof Output>['topGoalies'][number] => ({
        playerId: goalie.playerId,
        name: `${goalie.firstName} ${goalie.lastName}`,
        seasons: GetFranchiseHistoryTool.span(
          goalie.firstSeasonForGameType,
          goalie.lastSeasonForGameType,
        ),
        gamesPlayed: goalie.gamesPlayed,
        wins: goalie.wins ?? undefined,
        shutouts: goalie.shutouts ?? undefined,
        goalsAgainstAverage: StatFormat.round(
          goalie.goalsAgainstAverage ?? undefined,
          2,
        ),
      })),
    };
  }

  /**
   * Adds up totals across a franchise's team names.
   *
   * @param {FranchiseTeamTotals[]} rows Rows for one game type.
   * @returns {z.infer<typeof Totals>} The totals.
   */
  private static totals(rows: FranchiseTeamTotals[]): z.infer<typeof Totals> {
    const sum = (key: keyof FranchiseTeamTotals): number => (GetFranchiseHistoryTool.sum(
      rows,
      key,
    ));

    return {
      gamesPlayed: sum('gamesPlayed'),
      wins: sum('wins'),
      losses: sum('losses'),
      ties: sum('ties') || undefined,
      overtimeLosses: sum('overtimeLosses') || undefined,
      points: sum('points') || undefined,
      goalsFor: sum('goalsFor'),
      goalsAgainst: sum('goalsAgainst'),
    };
  }

  /**
   * Sums one numeric field.
   *
   * @param {FranchiseTeamTotals[]} rows Rows.
   * @param {keyof FranchiseTeamTotals} key Field.
   * @returns {number} The sum.
   */
  private static sum(
    rows: FranchiseTeamTotals[],
    key: keyof FranchiseTeamTotals,
  ): number {
    return rows.reduce((total: number, row: FranchiseTeamTotals): number => (total + (typeof row[key] === 'number' ? row[key] : 0)), 0);
  }

  /**
   * A span of seasons, e.g. "1997-98 to 2007-08".
   *
   * @param {number | null | undefined} first First season ID.
   * @param {number | null | undefined} last Last season ID.
   * @returns {string | undefined} The span.
   */
  private static span(
    first: number | null | undefined,
    last: number | null | undefined,
  ): string | undefined {
    if (!first) {
      return undefined;
    }

    return last && last !== first ? `${SeasonResolver.label(first)} to ${SeasonResolver.label(last)}` : SeasonResolver.label(first);
  }
}
