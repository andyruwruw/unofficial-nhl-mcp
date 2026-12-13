// Packages
import { z } from 'zod';

// Local Imports
import { SeasonResolver } from '../resolve/season-resolver';
import { TeamResolver } from '../resolve/team-resolver';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type {
  ClubSkater,
  ClubGoalie,
} from '../nhl/schemas/team-schemas';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_team_stats`.
 */
const Input = z.object({
  team: ToolInputs.team(),
  season: ToolInputs.season(),
  gameType: ToolInputs.gameType(),
});

/**
 * A skater's season line.
 */
const SkaterOutput = z.object({
  playerId: z.number(),
  name: z.string(),
  position: z.string(),
  gamesPlayed: z.number(),
  goals: z.number(),
  assists: z.number(),
  points: z.number(),
  plusMinus: z.number(),
  pim: z.number(),
  powerPlayGoals: z.number(),
  shorthandedGoals: z.number(),
  gameWinningGoals: z.number(),
  shots: z.number(),
  shootingPct: z.number().optional(),
  avgToi: z.string().optional(),
  faceoffPct: z.number().optional(),
});

/**
 * A goalie's season line.
 */
const GoalieOutput = z.object({
  playerId: z.number(),
  name: z.string(),
  gamesPlayed: z.number(),
  gamesStarted: z.number().optional(),
  wins: z.number().optional(),
  losses: z.number().optional(),
  otLosses: z.number().optional(),
  goalsAgainstAvg: z.number().optional(),
  savePct: z.number().optional(),
  shutouts: z.number().optional(),
  shotsAgainst: z.number().optional(),
  saves: z.number().optional(),
});

/**
 * Output of `get_team_stats`.
 */
const Output = z.object({
  team: z.string(),
  name: z.string(),
  season: z.string(),
  gameType: z.string(),
  skaters: z.array(SkaterOutput).describe('Sorted by points.'),
  goalies: z.array(GoalieOutput).describe('Sorted by games played.'),
});

/**
 * Season stats for every player on a team.
 */
export class GetTeamStatsTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_team_stats';

  /**
   * Tool title.
   */
  readonly title = 'Team player stats';

  /**
   * Tool description.
   */
  readonly description = 'Season stats for every player on one NHL team: skaters (goals, assists, points, +/-, PIM, PP and SH goals, shots, shooting %, TOI, faceoff %) sorted by points, and goalies (record, GAA, save %, shutouts). Use for "who leads the Leafs in scoring". Optional: season (default current), gameType (regular or playoffs). For league-wide leaders use get_stat_leaders.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches and trims club stats.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The team's stats.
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

    const stats = call.data(await web.clubStats(
      team.abbrev,
      season,
      ToolInputs.gameTypeCode(input.gameType),
    ));

    if (!stats.skaters.length && !stats.goalies.length) {
      call.note(input.gameType === 'playoffs' ? `${team.abbrev} has no playoff games in ${SeasonResolver.label(season)}, either because they missed the playoffs or the playoffs haven't started.` : `The NHL has no ${team.abbrev} stats for ${SeasonResolver.label(season)} yet.`);
    }

    return {
      team: team.abbrev,
      name: team.name,
      season: SeasonResolver.label(season),
      gameType: input.gameType,
      skaters: [...stats.skaters].sort((a: ClubSkater, b: ClubSkater): number => (b.points - a.points || b.goals - a.goals))
        .map((skater: ClubSkater): z.infer<typeof SkaterOutput> => ({
          playerId: skater.playerId,
          name: StatFormat.name(
            skater.firstName,
            skater.lastName,
          ),
          position: skater.positionCode,
          gamesPlayed: skater.gamesPlayed,
          goals: skater.goals,
          assists: skater.assists,
          points: skater.points,
          plusMinus: skater.plusMinus,
          pim: skater.penaltyMinutes,
          powerPlayGoals: skater.powerPlayGoals,
          shorthandedGoals: skater.shorthandedGoals,
          gameWinningGoals: skater.gameWinningGoals,
          shots: skater.shots,
          shootingPct: StatFormat.round(skater.shootingPctg),
          avgToi: StatFormat.toi(skater.avgTimeOnIcePerGame),
          faceoffPct: skater.faceoffWinPctg ? StatFormat.round(skater.faceoffWinPctg) : undefined,
        })),
      goalies: [...stats.goalies].sort((a: ClubGoalie, b: ClubGoalie): number => (b.gamesPlayed - a.gamesPlayed))
        .map((goalie: ClubGoalie): z.infer<typeof GoalieOutput> => ({
          playerId: goalie.playerId,
          name: StatFormat.name(
            goalie.firstName,
            goalie.lastName,
          ),
          gamesPlayed: goalie.gamesPlayed,
          gamesStarted: goalie.gamesStarted,
          wins: goalie.wins,
          losses: goalie.losses,
          otLosses: goalie.overtimeLosses,
          goalsAgainstAvg: StatFormat.round(
            goalie.goalsAgainstAverage,
            2,
          ),
          savePct: StatFormat.round(goalie.savePercentage),
          shutouts: goalie.shutouts,
          shotsAgainst: goalie.shotsAgainst,
          saves: goalie.saves,
        })),
    };
  }
}
