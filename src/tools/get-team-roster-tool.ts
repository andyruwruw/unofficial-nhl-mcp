// Packages
import { z } from 'zod';

// Local Imports
import { SeasonResolver } from '../resolve/season-resolver';
import { TeamResolver } from '../resolve/team-resolver';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type { RosterPlayer } from '../nhl/schemas/team-schemas';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_team_roster`.
 */
const Input = z.object({
  team: ToolInputs.team(),
  season: ToolInputs.season(),
});

/**
 * A rostered player.
 */
const PlayerOutput = z.object({
  playerId: z.number(),
  name: z.string(),
  number: z.number().optional(),
  position: z.string(),
  shootsCatches: z.string().optional(),
  height: z.string().optional(),
  weightLbs: z.number().optional(),
  birthDate: z.string().optional(),
  birthPlace: z.string().optional(),
});

/**
 * Output of `get_team_roster`.
 */
const Output = z.object({
  team: z.string(),
  name: z.string(),
  season: z.string(),
  forwards: z.array(PlayerOutput),
  defense: z.array(PlayerOutput),
  goalies: z.array(PlayerOutput),
});

/**
 * A team's roster for a season.
 */
export class GetTeamRosterTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_team_roster';

  /**
   * Tool title.
   */
  readonly title = 'Team roster';

  /**
   * Tool description.
   */
  readonly description = 'An NHL team\'s roster for a season, grouped into forwards, defense and goalies: player IDs, numbers, positions, handedness, size, birth date and place. Optional: season (default current). For the team\'s stats use get_team_stats. Has no injury, injured reserve or line information; search the web for that.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches and trims the roster.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The roster.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      seasons,
      teams,
      web,
    } = call.services;
    const [
      team,
      season,
    ] = await Promise.all([
      teams.resolve(input.team),
      seasons.resolve(input.season),
    ]);
    TeamResolver.checkSeason(
      team,
      season,
    );

    const roster = call.data(await web.roster(
      team.abbrev,
      season,
    ));
    if (!roster.forwards.length && !roster.defensemen.length && !roster.goalies.length) {
      call.note(`The NHL has no roster for ${team.abbrev} in ${SeasonResolver.label(season)}. get_team_stats lists everyone who played for the team that season.`);
    }

    return {
      team: team.abbrev,
      name: team.name,
      season: SeasonResolver.label(season),
      forwards: roster.forwards.map((player: RosterPlayer): z.infer<typeof PlayerOutput> => (GetTeamRosterTool.player(player))),
      defense: roster.defensemen.map((player: RosterPlayer): z.infer<typeof PlayerOutput> => (GetTeamRosterTool.player(player))),
      goalies: roster.goalies.map((player: RosterPlayer): z.infer<typeof PlayerOutput> => (GetTeamRosterTool.player(player))),
    };
  }

  /**
   * Trims one roster entry.
   *
   * @param {RosterPlayer} player NHL roster player.
   * @returns {z.infer<typeof PlayerOutput>} The trimmed player.
   */
  private static player(player: RosterPlayer): z.infer<typeof PlayerOutput> {
    return {
      playerId: player.id,
      name: StatFormat.name(
        player.firstName,
        player.lastName,
      ),
      number: player.sweaterNumber,
      position: player.positionCode,
      shootsCatches: player.shootsCatches,
      height: StatFormat.height(player.heightInInches),
      weightLbs: player.weightInPounds,
      birthDate: player.birthDate,
      birthPlace: [
        player.birthCity?.default,
        player.birthCountry,
      ].filter(Boolean).join(', ') || undefined,
    };
  }
}
