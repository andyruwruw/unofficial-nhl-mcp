// Packages
import { z } from 'zod';

// Local Imports
import {
  GameOutput,
  GameFormat,
} from './format/game-format';
import { ToolInputs } from './format/tool-inputs';
import { NhlTool } from './nhl-tool';

// Types
import type { GameSummary } from '../nhl/schemas/game-schemas';
import type { Game } from './format/game-format';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_scores`.
 */
const Input = z.object({
  date: ToolInputs.date(),
  timezone: ToolInputs.timezone(),
  team: ToolInputs.team('Only show this team\'s game').optional(),
});

/**
 * Output of `get_scores`.
 */
const Output = z.object({
  date: z.string(),
  timezone: z.string(),
  games: z.array(GameOutput),
});

/**
 * Live and final scores for every game on a date.
 */
export class GetScoresTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_scores';

  /**
   * Tool title.
   */
  readonly title = 'Scores';

  /**
   * Tool description.
   */
  readonly description = 'Live and final NHL scores for a date: teams, score, shots, period and clock for games in progress, and how final games ended (REG, OT, SO). Use for "what was the score", "who won last night" or "is the game on". Optional: date (default today), timezone, team to show one team\'s game. Games are grouped by NHL game date (the North American date), so with a far-off timezone a game can show a local start time on the next calendar day. For goal scorers and stats of a single game use get_game.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches and trims the scores.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} Games on the date.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      dates,
      teams,
      web,
    } = call.services;
    const timezone = dates.zone(input.timezone);
    const date = dates.resolve(
      input.date,
      timezone,
    );
    const team = input.team ? await teams.resolve(input.team) : undefined;

    const score = call.data(await web.score(date));
    const names = await call.teamNames();
    const games = score.games.filter((game: GameSummary): boolean => (!team || game.awayTeam.abbrev === team.abbrev || game.homeTeam.abbrev === team.abbrev));
    if (!games.length) {
      call.note(team ? `${team.abbrev} didn't play on ${date}. get_team_schedule shows its recent and upcoming games.` : `No NHL games on ${date}.`);
    }

    return {
      date,
      timezone,
      games: games.map((game: GameSummary): Game => (GameFormat.game(
        game,
        {
          dates,
          timezone,
          names,
        },
        date,
      ))),
    };
  }
}
