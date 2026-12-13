// Packages
import { z } from 'zod';

// Local Imports
import { NhlNotFoundError } from '../nhl/nhl-errors';
import { ResolveError } from '../resolve/resolve-error';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type {
  DraftRanking,
  DraftPick,
} from '../nhl/schemas/league-schemas';
import type { ToolCall } from './tool-call';

/**
 * Ranking category codes the NHL uses.
 */
const CATEGORIES = {
  'na-skaters': 1,
  'intl-skaters': 2,
  'na-goalies': 3,
  'intl-goalies': 4,
} as const;

/**
 * Input for `get_draft`.
 */
const Input = z.object({
  view: z.enum([
    'picks',
    'rankings',
  ])
    .default('picks')
    .describe('picks: who was selected. rankings: NHL Central Scouting prospect rankings. Default picks.'),
  year: z.number()
    .int()
    .min(1979)
    .max(2100)
    .optional()
    .describe('Draft year, 1979 or later (the NHL API has no earlier drafts). Defaults to the most recent draft.'),
  round: z.number()
    .int()
    .min(1)
    .max(25)
    .optional()
    .describe('Picks only: one round. Default all rounds, up to limit.'),
  team: ToolInputs.team('Picks only: picks made by this team').optional(),
  category: z.enum([
    'na-skaters',
    'intl-skaters',
    'na-goalies',
    'intl-goalies',
  ])
    .default('na-skaters')
    .describe('Rankings only: North American or international skaters or goalies. Default na-skaters.'),
  limit: z.number()
    .int()
    .min(1)
    .max(300)
    .default(32)
    .describe('Maximum entries, 1 to 300. Default 32 (one round of picks).'),
});

/**
 * Output of `get_draft`.
 */
const Output = z.object({
  view: z.string(),
  year: z.number(),
  state: z.string()
    .optional()
    .describe('Picks only: the NHL\'s draft state, e.g. "over" once complete.'),
  category: z.string().optional(),
  picks: z.array(z.object({
    round: z.number(),
    pickInRound: z.number(),
    overall: z.number(),
    team: z.string(),
    originalTeam: z.string()
      .optional()
      .describe('Team that originally owned the pick, when it was traded.'),
    name: z.string(),
    position: z.string().optional(),
    country: z.string().optional(),
    amateurClub: z.string().optional(),
    amateurLeague: z.string().optional(),
  })).optional(),
  rankings: z.array(z.object({
    rank: z.number().optional(),
    midtermRank: z.number().optional(),
    finalRank: z.number().optional(),
    name: z.string(),
    position: z.string().optional(),
    shootsCatches: z.string().optional(),
    height: z.string().optional(),
    weightLbs: z.number().optional(),
    birthDate: z.string().optional(),
    country: z.string().optional(),
    amateurClub: z.string().optional(),
    amateurLeague: z.string().optional(),
  })).optional(),
});

/**
 * Draft selections or prospect rankings.
 */
export class GetDraftTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_draft';

  /**
   * Tool title.
   */
  readonly title = 'NHL draft';

  /**
   * Tool description.
   */
  readonly description = 'NHL Entry Draft data. view="picks" (default): selections with round, overall pick, team, player, position and amateur club; filter by year (default latest), round or team. view="rankings": NHL Central Scouting prospect rankings by category (na-skaters, intl-skaters, na-goalies, intl-goalies) for a year.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches picks or rankings.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The draft data.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      teams,
      web,
    } = call.services;

    if (input.view === 'rankings') {
      const response = call.data(await web.draftRankings(
        input.year ?? 'now',
        CATEGORIES[input.category],
      ));
      GetDraftTool.noteTruncated(
        call,
        input.limit,
        response.rankings.length,
        'prospects',
      );

      return {
        view: 'rankings',
        year: response.draftYear,
        category: input.category,
        rankings: response.rankings.slice(
          0,
          input.limit,
        ).map((prospect: DraftRanking): NonNullable<z.infer<typeof Output>['rankings']>[number] => ({
          rank: prospect.finalRank ?? prospect.midtermRank,
          midtermRank: prospect.midtermRank,
          finalRank: prospect.finalRank,
          name: `${prospect.firstName} ${prospect.lastName}`,
          position: prospect.positionCode,
          shootsCatches: prospect.shootsCatches,
          height: StatFormat.height(prospect.heightInInches),
          weightLbs: prospect.weightInPounds,
          birthDate: prospect.birthDate,
          country: prospect.birthCountry,
          amateurClub: prospect.lastAmateurClub,
          amateurLeague: prospect.lastAmateurLeague,
        })),
      };
    }

    const team = input.team ? await teams.resolve(input.team) : undefined;
    const latest = call.data(await web.draftPicks('now')).draftYear;
    const year = input.year ?? latest;
    if (year > latest) {
      throw new ResolveError(`The ${year} draft hasn't happened; the latest is ${latest}. For upcoming prospects use view "rankings".`);
    }

    let response;
    try {
      response = call.data(await web.draftPicks(
        year,
        input.round ?? 'all',
      ));
    } catch (error) {
      if (error instanceof NhlNotFoundError) {
        throw new ResolveError(`The NHL has no ${year} draft picks${input.round ? ` for round ${input.round}` : ''}. Drafts since 2005 have 7 rounds; earlier drafts had up to 12.`);
      }

      throw error;
    }

    const picks = response.picks.filter((pick: DraftPick): boolean => (!team || pick.teamAbbrev === team.abbrev));
    if (!response.picks.length) {
      call.note(`The ${year} draft has no picks${input.round ? ` in round ${input.round}` : ''}. Drafts since 2005 have 7 rounds.`);
    } else if (!picks.length && team) {
      call.note(`${team.abbrev} made no picks${input.round ? ` in round ${input.round}` : ''} in the ${year} draft.`);
    }

    GetDraftTool.noteTruncated(
      call,
      input.limit,
      picks.length,
      'picks',
    );

    return {
      view: 'picks',
      year: response.draftYear,
      state: response.state,
      picks: picks.slice(
        0,
        input.limit,
      ).map((pick: DraftPick): NonNullable<z.infer<typeof Output>['picks']>[number] => ({
        round: pick.round,
        pickInRound: pick.pickInRound,
        overall: pick.overallPick,
        team: pick.teamAbbrev,
        originalTeam: GetDraftTool.originalTeam(pick),
        name: StatFormat.name(
          pick.firstName,
          pick.lastName,
        ) || 'Unknown',
        position: pick.positionCode,
        country: pick.countryCode,
        amateurClub: pick.amateurClubName,
        amateurLeague: pick.amateurLeague,
      })),
    };
  }

  /**
   * Notes when the limit cut the list short.
   *
   * @param {ToolCall} call Services for this call.
   * @param {number} limit Entries shown at most.
   * @param {number} total Entries available.
   * @param {string} what What the entries are.
   */
  private static noteTruncated(
    call: ToolCall,
    limit: number,
    total: number,
    what: string,
  ): void {
    if (total > limit) {
      call.note(`Showing ${limit} of ${total} ${what}; raise limit (up to 300) or filter by round or team for more.`);
    }
  }

  /**
   * The team that originally owned a traded pick.
   *
   * @param {DraftPick} pick NHL pick.
   * @returns {string | undefined} Original owner, or undefined if the pick wasn't traded.
   */
  private static originalTeam(pick: DraftPick): string | undefined {
    const original = pick.teamPickHistory?.split('-')[0];

    return original && original !== pick.teamAbbrev ? original : undefined;
  }
}
