// Packages
import { z } from 'zod';

// Local Imports
import { NhlTool } from './nhl-tool';

// Types
import type { ToolCall } from './tool-call';

/**
 * Input for `search_players`.
 */
const Input = z.object({
  query: z.string()
    .trim()
    .min(2)
    .describe('Full or partial player name, e.g. "Hughes" or "Connor Mc". Matches from the start of first or last names; misspellings won\'t match.'),
  activeOnly: z.boolean()
    .default(false)
    .describe('Only return active players. Default false.'),
  limit: z.number()
    .int()
    .min(1)
    .max(25)
    .default(10)
    .describe('Maximum results, 1 to 25. Default 10.'),
});

/**
 * Output of `search_players`.
 */
const Output = z.object({
  players: z.array(z.object({
    playerId: z.number(),
    name: z.string(),
    position: z.string().optional(),
    team: z.string()
      .optional()
      .describe('Current team, or last team for inactive players.'),
    active: z.boolean(),
  })),
});

/**
 * Finds players by name.
 */
export class SearchPlayersTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'search_players';

  /**
   * Tool title.
   */
  readonly title = 'Search players';

  /**
   * Tool description.
   */
  readonly description = 'Search NHL players, current and historical, by full or partial name. Returns player IDs, positions, teams and whether each player is active, with active players first. Use it to tell players with the same name apart; other tools also accept names directly.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Runs the search.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} Matching players.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const players = await call.services.players.search(
      input.query,
      input.limit,
      input.activeOnly,
    );
    if (players.length === 0) {
      call.note(`No ${input.activeOnly ? 'active ' : ''}players match "${input.query}". Search matches the start of names, so check the spelling or try fewer letters.`);
    }

    return {
      players,
    };
  }
}
