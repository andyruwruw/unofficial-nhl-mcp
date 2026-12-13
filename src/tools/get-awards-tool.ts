// Packages
import { z } from 'zod';

// Local Imports
import { SeasonResolver } from '../resolve/season-resolver';
import { PlayerResolver } from '../resolve/player-resolver';
import { ResolveError } from '../resolve/resolve-error';
import { TextMatcher } from '../resolve/text-matcher';
import { ToolInputs } from './format/tool-inputs';
import { NhlTool } from './nhl-tool';

// Types
import type {
  AwardDetail,
  Trophy,
} from '../nhl/schemas/records-schemas';
import type { CayenneCondition } from '../nhl/cayenne-query-builder';
import type { NhlResponse } from '../nhl/nhl-client';
import type { StatsTeam } from '../nhl/schemas/league-schemas';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_awards`.
 */
const Input = z.object({
  trophy: z.string()
    .min(1)
    .optional()
    .describe('Trophy or award, e.g. Hart, Vezina, Norris, Calder, Conn Smythe, Art Ross, Stanley Cup, or a nickname like MVP or rookie of the year.'),
  player: ToolInputs.player().optional(),
  season: z.string()
    .optional()
    .describe('Only this season, as 2025-26, 20252026, or 2025. Omit for every season.'),
  includeFinalists: z.boolean()
    .default(false)
    .describe('Include runners-up and finalists, not just winners. Default false.'),
  limit: z.number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe('Most results to return, newest first, 1 to 100. Default 20.'),
});

/**
 * Output of `get_awards`.
 */
const Output = z.object({
  trophy: z.object({
    name: z.string(),
    description: z.string().optional(),
  }).optional(),
  player: z.string().optional(),
  results: z.array(z.object({
    season: z.string(),
    trophy: z.string(),
    status: z.string().describe('winner, runner-up or finalist.'),
    name: z.string().optional(),
    playerId: z.number().optional(),
    team: z.string().optional(),
  })),
});

/**
 * NHL trophy and award winners from the NHL records site.
 */
export class GetAwardsTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Common names for trophies, mapped to words in the official name.
   */
  private static readonly ALIASES: Readonly<Record<string, string>> = {
    'mvp': 'hart',
    'most valuable player': 'hart',
    'rookie of the year': 'calder',
    'best rookie': 'calder',
    'rookie': 'calder',
    'best defenseman': 'norris',
    'best defenceman': 'norris',
    'best goalie': 'vezina',
    'best goaltender': 'vezina',
    'playoff mvp': 'conn smythe',
    'scoring title': 'art ross',
    'scoring champion': 'art ross',
    'goal scoring': 'richard',
    'rocket richard': 'richard',
    'best defensive forward': 'selke',
    'sportsmanship': 'lady byng',
    'coach of the year': 'jack adams',
    'gm of the year': 'general manager',
    'cup': 'stanley cup',
    'presidents trophy': 'presidents',
  };

  /**
   * Trophy category for team awards (Stanley Cup, Presidents' Trophy, conference trophies).
   */
  private static readonly TEAM_CATEGORY = 1;

  /**
   * Rows per request when paging a team award.
   */
  private static readonly PAGE = 2000;

  /**
   * Readable award statuses.
   */
  private static readonly STATUS: Readonly<Record<string, string>> = {
    WINNER: 'winner',
    RUNNER_UP: 'runner-up',
    FINALIST: 'finalist',
  };

  /**
   * Tool name.
   */
  readonly name = 'get_awards';

  /**
   * Tool title.
   */
  readonly title = 'Trophies and awards';

  /**
   * Tool description.
   */
  readonly description = 'NHL trophy and award results from the NHL records site, newest first: the Stanley Cup, Hart, Vezina, Norris, Calder, Conn Smythe, Art Ross, Rocket Richard, Selke, Lady Byng, Jack Adams and more. Filter by trophy, player and season; optionally include finalists. Use for "who won the Hart last year", "every Vezina winner since 2010", "what awards has McDavid won". Needs trophy or player.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Resolves the trophy and player, then lists results.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The results.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    if (!input.trophy && !input.player) {
      throw new ResolveError('Pass a trophy (e.g. Hart, Vezina, Stanley Cup), a player, or both.');
    }

    const {
      players,
      records,
      seasons,
      stats,
    } = call.services;
    const trophies = call.data(await records.trophies());
    const trophy = input.trophy ? GetAwardsTool.trophy(
      input.trophy,
      trophies,
    ) : undefined;
    const match = input.player ? await players.resolveMatch(input.player) : undefined;
    const season = input.season ? await seasons.resolve(input.season) : undefined;

    if (match?.alsoMatched.length) {
      call.note(PlayerResolver.alsoMatchedNote(
        input.player!,
        match.alsoMatched,
      ));
    }

    const conditions: CayenneCondition[] = [];

    if (trophy) {
      conditions.push({
        property: 'trophyId',
        operator: '=',
        value: trophy.id,
      });
    }

    if (match) {
      conditions.push({
        property: 'playerId',
        operator: '=',
        value: match.playerId,
      });
    }

    if (season) {
      conditions.push({
        property: 'seasonId',
        operator: '=',
        value: season,
      });
    }

    if (!input.includeFinalists) {
      conditions.push({
        property: 'status',
        operator: '=',
        value: 'WINNER',
      });
    }

    const teamAward = trophy?.categoryId === GetAwardsTool.TEAM_CATEGORY && !match;
    const [
      awards,
      franchises,
    ] = await Promise.all([
      teamAward ? GetAwardsTool.teamAwardRows(
        call,
        conditions,
        input.limit,
      ) : records.awards(
        conditions,
        input.limit,
      ).then((response: NhlResponse<AwardDetail[]>): AwardDetail[] => (call.data(response))),
      stats.teams(),
    ]);
    const triCodes = new Map(call.data(franchises).map((team: StatsTeam): [number, string] => ([
      team.id,
      team.triCode,
    ])));
    const names = new Map(trophies.map((candidate: Trophy): [number, string] => ([
      candidate.id,
      candidate.name,
    ])));
    const seen = new Set<string>();
    const results = awards.flatMap((award: AwardDetail): z.infer<typeof Output>['results'] => {
      const team = award.teamId ? triCodes.get(award.teamId) : undefined;

      if (teamAward) {
        const key = `${award.seasonId}:${award.status}:${team}`;
        if (seen.has(key)) {
          return [];
        }

        seen.add(key);
      }

      return [
        {
          season: SeasonResolver.label(award.seasonId),
          trophy: names.get(award.trophyId) ?? String(award.trophyId),
          status: GetAwardsTool.STATUS[award.status] ?? award.status.toLowerCase(),
          name: teamAward ? undefined : award.fullName ?? undefined,
          playerId: teamAward ? undefined : award.playerId ?? undefined,
          team,
        },
      ];
    })
      .slice(
        0,
        input.limit,
      );

    if (!results.length) {
      call.note(`No ${input.includeFinalists ? 'results' : 'winners'} match${trophy ? ` the ${trophy.name}` : ''}${match ? ` for ${input.player}` : ''}${season ? ` in ${SeasonResolver.label(season)}` : ''}.`);
    }

    return {
      trophy: trophy ? {
        name: trophy.name,
        description: trophy.briefDescription ?? undefined,
      } : undefined,
      player: input.player,
      results,
    };
  }

  /**
   * Rows for a team award. The records site lists every player on each winning team, so it pages until it has enough seasons.
   *
   * @param {ToolCall} call Services for this call.
   * @param {CayenneCondition[]} conditions Filters.
   * @param {number} seasons Seasons wanted.
   * @returns {Promise<AwardDetail[]>} The rows, newest first.
   */
  private static async teamAwardRows(
    call: ToolCall,
    conditions: CayenneCondition[],
    seasons: number,
  ): Promise<AwardDetail[]> {
    const rows: AwardDetail[] = [];

    for (let start = 0; ; start += GetAwardsTool.PAGE) {
      const page = call.data(await call.services.records.awards(
        conditions,
        GetAwardsTool.PAGE,
        start,
      ));
      rows.push(...page);

      if (page.length < GetAwardsTool.PAGE || new Set(rows.map((row: AwardDetail): number => (row.seasonId))).size > seasons) {
        return rows;
      }
    }
  }

  /**
   * Finds a trophy by name, short name or nickname.
   *
   * @param {string} input What the caller asked for.
   * @param {Trophy[]} trophies Every trophy.
   * @returns {Trophy} The trophy.
   */
  private static trophy(
    input: string,
    trophies: Trophy[],
  ): Trophy {
    const normalize = (text: string): string => (TextMatcher.normalize(text.replace(
      /[’'"“”]/g,
      '',
    )));
    const query = normalize(input).replace(
      / (trophy|award|memorial)$/,
      '',
    );
    const wanted = GetAwardsTool.ALIASES[query] ?? query;
    const matches = trophies.filter((trophy: Trophy): boolean => (normalize(`${trophy.name} ${trophy.shortName ?? ''}`).includes(wanted)));

    if (matches.length === 1) {
      return matches[0]!;
    }

    const exact = matches.find((trophy: Trophy): boolean => (normalize(trophy.name).startsWith(wanted)));
    if (exact) {
      return exact;
    }

    throw new ResolveError(
      matches.length ? `"${input}" matches several awards: ${matches.map((trophy: Trophy): string => (trophy.name)).join(', ')}. Be more specific.` : `No NHL award matches "${input}". Awards: ${trophies.map((trophy: Trophy): string => (trophy.name)).join(', ')}.`,
      trophies.map((trophy: Trophy): string => (trophy.name)),
    );
  }
}
