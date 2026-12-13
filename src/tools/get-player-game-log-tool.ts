// Packages
import { z } from 'zod';

// Local Imports
import { PlayerResolver } from '../resolve/player-resolver';
import { SeasonResolver } from '../resolve/season-resolver';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type { GameLogEntry } from '../nhl/schemas/player-schemas';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_player_game_log`.
 */
const Input = z.object({
  player: ToolInputs.player(),
  season: ToolInputs.season(),
  gameType: ToolInputs.gameType(),
  last: z.number()
    .int()
    .min(1)
    .max(110)
    .optional()
    .describe('Only the most recent N games. Default: every game that season.'),
  opponent: ToolInputs.team('Only games against this opponent')
    .optional(),
});

/**
 * One game in the log.
 */
const GameLineOutput = z.object({
  gameId: z.number(),
  date: z.string(),
  team: z.string(),
  opponent: z.string(),
  home: z.boolean(),
  goals: z.number().optional(),
  assists: z.number().optional(),
  points: z.number().optional(),
  plusMinus: z.number().optional(),
  powerPlayGoals: z.number().optional(),
  powerPlayPoints: z.number().optional(),
  gameWinningGoals: z.number().optional(),
  shots: z.number().optional(),
  pim: z.number().optional(),
  shifts: z.number().optional(),
  toi: z.string().optional(),
  started: z.boolean().optional(),
  decision: z.string().optional(),
  shotsAgainst: z.number().optional(),
  goalsAgainst: z.number().optional(),
  savePct: z.number().optional(),
});

/**
 * Output of `get_player_game_log`.
 */
const Output = z.object({
  playerId: z.number(),
  name: z.string(),
  season: z.string(),
  gameType: z.string(),
  gamesShown: z.number(),
  games: z.array(GameLineOutput).describe('Most recent first.'),
});

/**
 * A player's game-by-game stats for a season.
 */
export class GetPlayerGameLogTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_player_game_log';

  /**
   * Tool title.
   */
  readonly title = 'Player game log';

  /**
   * Tool description.
   */
  readonly description = 'Game-by-game stats for one NHL player in a season, most recent first: opponent, goals, assists, points, +/-, shots, TOI, and for goalies decision, shots against and save %. Accepts a name or player ID. Optional: season (default current), gameType (regular or playoffs), opponent, last N games. Use for streaks, "how has he played lately" and "how did he do against Calgary".';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Resolves the player and season and trims the log.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The log.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      players,
      seasons,
      web,
    } = call.services;
    const [
      {
        playerId,
        alsoMatched,
      },
      season,
      opponent,
    ] = await Promise.all([
      players.resolveMatch(input.player),
      seasons.resolve(input.season),
      input.opponent === undefined ? undefined : call.services.teams.resolve(input.opponent),
    ]);

    const [
      landing,
      log,
    ] = await Promise.all([
      web.playerLanding(playerId),
      web.playerGameLog(
        playerId,
        season,
        ToolInputs.gameTypeCode(input.gameType),
      ),
    ]);
    const player = call.data(landing);
    const name = StatFormat.name(
      player.firstName,
      player.lastName,
    );
    const games = call.data(log).gameLog
      .filter((game: GameLogEntry): boolean => (opponent === undefined || game.opponentAbbrev === opponent.abbrev))
      .slice(
        0,
        input.last,
      );

    if (alsoMatched.length) {
      call.note(PlayerResolver.alsoMatchedNote(
        input.player,
        alsoMatched,
      ));
    }

    if (games.length === 0) {
      call.note(`No ${input.gameType === 'playoffs' ? 'playoff' : 'regular season'} games for ${name} in ${SeasonResolver.label(season)}${opponent === undefined ? '' : ` against ${opponent.abbrev}`}.`);
    }

    return {
      playerId,
      name,
      season: SeasonResolver.label(season),
      gameType: input.gameType,
      gamesShown: games.length,
      games: games.map((game: GameLogEntry): z.infer<typeof GameLineOutput> => ({
        gameId: game.gameId,
        date: game.gameDate,
        team: game.teamAbbrev,
        opponent: game.opponentAbbrev,
        home: game.homeRoadFlag === 'H',
        goals: game.goals,
        assists: game.assists,
        points: game.points,
        plusMinus: game.plusMinus,
        powerPlayGoals: game.powerPlayGoals,
        powerPlayPoints: game.powerPlayPoints,
        gameWinningGoals: game.gameWinningGoals,
        shots: game.shots,
        pim: game.pim,
        shifts: game.shifts,
        toi: game.toi,
        started: game.gamesStarted === undefined ? undefined : game.gamesStarted === 1,
        decision: game.decision,
        shotsAgainst: game.shotsAgainst,
        goalsAgainst: game.goalsAgainst,
        savePct: StatFormat.round(game.savePctg),
      })),
    };
  }
}
