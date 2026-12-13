// Packages
import { z } from 'zod';

// Local Imports
import {
  GameOutput,
  GameFormat,
} from './format/game-format';
import { TeamResolver } from '../resolve/team-resolver';
import { ToolInputs } from './format/tool-inputs';
import { NhlTool } from './nhl-tool';

// Types
import type { GameSummary } from '../nhl/schemas/game-schemas';
import type { Game } from './format/game-format';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_team_schedule`.
 */
const Input = z.object({
  team: ToolInputs.team(),
  view: z.enum([
    'upcoming',
    'recent',
    'month',
    'season',
  ])
    .default('upcoming')
    .describe('upcoming: next games from today. recent: latest completed games, newest first. month: every game in `month`. season: every game in `season`. Default upcoming.'),
  limit: z.number()
    .int()
    .min(1)
    .max(30)
    .default(5)
    .describe('Games to return for the upcoming and recent views; ignored by month and season. Default 5.'),
  month: z.string()
    .optional()
    .describe('YYYY-MM for the month view. Defaults to the current month.'),
  season: ToolInputs.season(),
  includePreseason: z.boolean()
    .default(false)
    .describe('Include preseason games in the season view. Default false.'),
  timezone: ToolInputs.timezone(),
});

/**
 * Output of `get_team_schedule`.
 */
const Output = z.object({
  team: z.string(),
  name: z.string(),
  view: z.string(),
  timezone: z.string(),
  seasonRecord: z.string()
    .optional()
    .describe('Regular season W-L-OTL across every completed game that season. Not given for the month view.'),
  recordInGamesShown: z.string()
    .optional()
    .describe('W-L-OTL in the listed final games only, excluding preseason. Playoff overtime losses count as losses.'),
  games: z.array(GameOutput),
});

/**
 * One team's games: upcoming, recent, a month or a whole season.
 */
export class GetTeamScheduleTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * How each view describes an empty result.
   */
  private static readonly EMPTY_KIND: Record<z.infer<typeof Input>['view'], string> = {
    upcoming: 'upcoming games',
    recent: 'completed games',
    month: 'games',
    season: 'games',
  };

  /**
   * Tool name.
   */
  readonly name = 'get_team_schedule';

  /**
   * Tool title.
   */
  readonly title = 'Team schedule';

  /**
   * Tool description.
   */
  readonly description = 'One NHL team\'s games with opponents, start times (UTC and local), scores and results. Views: upcoming (default, next 5), recent (last completed games, newest first), month (YYYY-MM), season (preseason excluded unless includePreseason). Includes the regular season record. Use for "when do the Leafs play next", "how did the Oilers do in their last 10". Optional: limit, month, season, timezone.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches the right schedule and filters it.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The games.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      seasons,
      dates,
      teams,
      web,
    } = call.services;
    const timezone = dates.zone(input.timezone);
    const team = await teams.resolve(input.team);
    const names = await call.teamNames();
    let listed: GameSummary[];

    if (input.view === 'month') {
      listed = call.data(await web.clubScheduleMonth(
        team.abbrev,
        dates.month(
          input.month,
          timezone,
        ),
      )).games;
    } else {
      const season = input.season ? await seasons.resolve(input.season) : 'now';

      TeamResolver.checkSeason(
        team,
        season === 'now' ? await seasons.current() : season,
      );

      listed = call.data(await web.clubScheduleSeason(
        team.abbrev,
        season,
      )).games;
    }

    const games = listed.map((game: GameSummary): Game => (GameFormat.game(
      game,
      {
        dates,
        timezone,
        names,
      },
    )));
    const selected = GetTeamScheduleTool.select(
      games,
      input.view,
      input.limit,
    ).filter((game: Game): boolean => (input.view !== 'season' || input.includePreseason || game.gameType !== 'preseason'));

    if (selected.length === 0) {
      const kind = GetTeamScheduleTool.EMPTY_KIND[input.view];

      call.note(`No ${kind} for ${team.abbrev} in that ${input.view === 'month' ? 'month' : 'season'}. The team may not have existed then, or the schedule may not be published yet.`);
    }

    return {
      team: team.abbrev,
      name: team.name,
      view: input.view,
      timezone,
      seasonRecord: input.view === 'month' ? undefined : GetTeamScheduleTool.record(
        games.filter((game: Game): boolean => (game.gameType === 'regular')),
        team.abbrev,
      ),
      recordInGamesShown: GetTeamScheduleTool.record(
        selected,
        team.abbrev,
      ),
      games: selected,
    };
  }

  /**
   * Picks the games for a view.
   *
   * @param {Game[]} games Every game in date order.
   * @param {z.infer<typeof Input>['view']} view Requested view.
   * @param {number} limit Games for upcoming and recent.
   * @returns {Game[]} The selected games.
   */
  private static select(
    games: Game[],
    view: z.infer<typeof Input>['view'],
    limit: number,
  ): Game[] {
    if (view === 'upcoming') {
      return games.filter((game: Game): boolean => (game.state === 'scheduled' || game.state === 'pregame' || game.state === 'live')).slice(
        0,
        limit,
      );
    }

    if (view === 'recent') {
      return games.filter((game: Game): boolean => (game.state === 'final'))
        .reverse()
        .slice(
          0,
          limit,
        );
    }

    return games;
  }

  /**
   * The team's record across the final games listed, excluding preseason.
   *
   * @param {Game[]} games Selected games.
   * @param {string} abbrev Team abbreviation.
   * @returns {string | undefined} W-L-OTL, or undefined when no listed game is final.
   */
  private static record(
    games: Game[],
    abbrev: string,
  ): string | undefined {
    const finals = games.filter((game: Game): boolean => (game.state === 'final' && game.gameType !== 'preseason'));
    if (!finals.length) {
      return undefined;
    }

    let wins = 0;
    let losses = 0;
    let otLosses = 0;

    for (const game of finals) {
      const us = game.home.abbrev === abbrev ? game.home : game.away;
      const them = game.home.abbrev === abbrev ? game.away : game.home;

      if ((us.score ?? 0) > (them.score ?? 0)) {
        wins++;
      } else if (game.gameType === 'regular' && (game.endedIn === 'OT' || game.endedIn === 'SO')) {
        otLosses++;
      } else {
        losses++;
      }
    }

    return `${wins}-${losses}-${otLosses}`;
  }
}
