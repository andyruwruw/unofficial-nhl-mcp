// Packages
import { z } from 'zod';

// Local Imports
import {
  GameOutput,
  GameFormat,
} from './format/game-format';
import { DateResolver } from '../resolve/date-resolver';
import { ToolInputs } from './format/tool-inputs';
import { NhlTool } from './nhl-tool';

// Types
import type {
  ScheduleResponse,
  GameSummary,
} from '../nhl/schemas/game-schemas';
import type { Game } from './format/game-format';
import type { ToolCall } from './tool-call';

/**
 * One day of a week schedule.
 */
type ScheduleDay = ScheduleResponse['gameWeek'][number];

/**
 * Input for `get_schedule`.
 */
const Input = z.object({
  date: ToolInputs.date(),
  days: z.number()
    .int()
    .min(1)
    .max(7)
    .default(1)
    .describe('How many days to include, starting at `date`. 1 to 7, default 1.'),
  timezone: ToolInputs.timezone(),
});

/**
 * Output of `get_schedule`.
 */
const Output = z.object({
  startDate: z.string(),
  endDate: z.string(),
  timezone: z.string(),
  days: z.array(z.object({
    date: z.string(),
    games: z.array(GameOutput),
  })),
});

/**
 * League-wide schedule for a date or a span of up to a week.
 */
export class GetScheduleTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_schedule';

  /**
   * Tool title.
   */
  readonly title = 'League schedule';

  /**
   * Tool description.
   */
  readonly description = 'League-wide NHL schedule: every game on a date, or on up to 7 consecutive days, with start times in UTC and local time. Use for "what games are on tonight" or "this week\'s games". Optional: date (default today), days (1 to 7, default 1), timezone. Games are grouped by NHL game date (the North American date), so with a far-off timezone a game can show a local start time on the next calendar day. For one team\'s schedule use get_team_schedule; for scores use get_scores.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches the week and keeps the requested days.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} Games by day.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      dates,
      web,
    } = call.services;
    const timezone = dates.zone(input.timezone);
    const startDate = dates.resolve(
      input.date,
      timezone,
    );
    const endDate = DateResolver.addDays(
      startDate,
      input.days - 1,
    );

    const schedule = call.data(await web.schedule(startDate));
    const names = await call.teamNames();
    const days = schedule.gameWeek.filter((day: ScheduleDay): boolean => (day.date >= startDate && day.date <= endDate));

    return {
      startDate,
      endDate,
      timezone,
      days: days.map((day: ScheduleDay): { date: string, games: Game[] } => ({
        date: day.date,
        games: day.games.map((game: GameSummary): Game => (GameFormat.game(
          game,
          {
            dates,
            timezone,
            names,
          },
          day.date,
        ))),
      })),
    };
  }
}
