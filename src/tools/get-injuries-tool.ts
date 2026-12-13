// Packages
import { z } from 'zod';

// Local Imports
import { TextMatcher } from '../resolve/text-matcher';
import { ToolInputs } from './format/tool-inputs';
import { NhlTool } from './nhl-tool';

// Types
import type { InjuryEntry } from '../resolve/injury-report';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_injuries`.
 */
const Input = z.object({
  team: ToolInputs.team('Only this team').optional(),
  player: z.string()
    .min(2)
    .optional()
    .describe('Only players whose name contains this text.'),
  status: z.enum([
    'out',
    'day-to-day',
    'injured-reserve',
  ])
    .optional()
    .describe('Only this status.'),
});

/**
 * Output of `get_injuries`.
 */
const Output = z.object({
  source: z.string(),
  injuries: z.array(z.object({
    player: z.string(),
    team: z.string().optional(),
    position: z.string().optional(),
    status: z.string(),
    injury: z.string().optional(),
    expectedReturn: z.string()
      .optional()
      .describe('Estimated return date, YYYY-MM-DD; a projection, not a guarantee.'),
    updated: z.string(),
    summary: z.string()
      .optional()
      .describe('Latest note; included when filtering by team or player.'),
    details: z.string()
      .optional()
      .describe('Longer note; included when filtering by team or player.'),
  })),
});

/**
 * The league-wide injury report from ESPN.
 */
export class GetInjuriesTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Input status values mapped to ESPN's.
   */
  private static readonly STATUS: Readonly<Record<string, string>> = {
    'out': 'out',
    'day-to-day': 'day-to-day',
    'injured-reserve': 'injured reserve',
  };

  /**
   * Tool name.
   */
  readonly name = 'get_injuries';

  /**
   * Tool title.
   */
  readonly title = 'Injury report';

  /**
   * Tool description.
   */
  readonly description = 'Current NHL injury report from ESPN (not the NHL, which publishes none): each injured player\'s status (Out, Day-To-Day, Injured Reserve), the injury, an estimated return date and the latest note. Use for "is Matthews hurt", "who is injured on the Oilers", "when is he expected back". Optional: team, player, status; filter by team or player to get the notes. Players not listed are presumed healthy, but the report can lag team announcements.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches and filters the report.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The injuries.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      injuries,
      teams,
    } = call.services;
    const team = input.team ? await teams.resolve(input.team) : undefined;
    const query = input.player ? TextMatcher.normalize(input.player) : undefined;
    const status = input.status ? GetInjuriesTool.STATUS[input.status] : undefined;
    const detailed = Boolean(team || query);
    const entries = call.data(await injuries.all()).filter((entry: InjuryEntry): boolean => ((!team || entry.team === team.abbrev)
      && (!query || TextMatcher.normalize(entry.player).includes(query))
      && (!status || entry.status.toLowerCase() === status)));

    if (!entries.length) {
      call.note(`ESPN lists no ${status ?? ''}${status ? ' ' : ''}injuries${team ? ` for ${team.abbrev}` : ''}${input.player ? ` matching "${input.player}"` : ''}. If a player is missing games anyway, search the web for team news.`);
    }

    return {
      source: 'ESPN injury report (notes by RotoWire)',
      injuries: entries.map((entry: InjuryEntry): z.infer<typeof Output>['injuries'][number] => ({
        ...entry,
        summary: detailed ? entry.summary : undefined,
        details: detailed ? entry.details : undefined,
      })),
    };
  }
}
