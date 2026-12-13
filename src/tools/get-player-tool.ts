// Packages
import { z } from 'zod';

// Local Imports
import {
  PlayerFormat,
  TotalsOutput,
} from './format/player-format';
import { PlayerResolver } from '../resolve/player-resolver';
import { SeasonResolver } from '../resolve/season-resolver';
import { InjuryReport } from '../resolve/injury-report';
import { CachePolicy } from '../nhl/cache-policy';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type {
  PlayerRecentGame,
  PlayerSeason,
} from '../nhl/schemas/player-schemas';
import type { GameSummary } from '../nhl/schemas/game-schemas';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_player`.
 */
const Input = z.object({
  player: ToolInputs.player(),
  seasonHistory: z.enum([
    'none',
    'nhl',
    'all',
  ])
    .default('none')
    .describe('Season-by-season history: none (default), nhl (NHL seasons only), or all (every league, junior and international included).'),
});

/**
 * A recent game line.
 */
const RecentGameOutput = z.object({
  gameId: z.number(),
  date: z.string(),
  team: z.string(),
  opponent: z.string(),
  home: z.boolean(),
  goals: z.number().optional(),
  assists: z.number().optional(),
  points: z.number().optional(),
  plusMinus: z.number().optional(),
  shots: z.number().optional(),
  toi: z.string().optional(),
  decision: z.string().optional(),
  shotsAgainst: z.number().optional(),
  goalsAgainst: z.number().optional(),
  savePct: z.number().optional(),
});

/**
 * Output of `get_player`.
 */
const Output = z.object({
  playerId: z.number(),
  name: z.string(),
  active: z.boolean(),
  position: z.string(),
  team: z.string().optional(),
  number: z.number().optional(),
  shootsCatches: z.string().optional(),
  height: z.string().optional(),
  weightLbs: z.number().optional(),
  birthDate: z.string().optional(),
  birthPlace: z.string().optional(),
  draft: z.string()
    .optional()
    .describe('e.g. "2015 EDM, round 1, pick 1 (1st overall)".'),
  hallOfFame: z.boolean(),
  currentSeason: z.object({
    season: z.string(),
    regularSeason: TotalsOutput.optional(),
    playoffs: TotalsOutput.optional(),
  }).optional(),
  career: z.object({
    regularSeason: TotalsOutput.optional(),
    playoffs: TotalsOutput.optional(),
  }),
  lastFiveGames: z.array(RecentGameOutput),
  lastGameDate: z.string()
    .optional()
    .describe('Date of the player\'s most recent NHL game.'),
  teamGamesSinceLastGame: z.number()
    .optional()
    .describe('Completed games the player\'s current team has played since the player\'s last game. A high number for an active player usually means injury, illness, scratch or reassignment; the NHL data doesn\'t say which.'),
  injury: z.object({
    status: z.string(),
    injury: z.string().optional(),
    expectedReturn: z.string().optional(),
    updated: z.string(),
    summary: z.string().optional(),
  })
    .optional()
    .describe('The player\'s entry on ESPN\'s injury report, if any.'),
  awards: z.array(z.object({
    award: z.string(),
    seasons: z.array(z.string()),
  })),
  seasons: z.array(TotalsOutput.extend({
    season: z.string(),
    league: z.string(),
    team: z.string(),
    gameType: z.enum([
      'regular',
      'playoffs',
    ]),
  })).optional(),
});

/**
 * Inferred output type.
 */
type PlayerOutput = z.infer<typeof Output>;

/**
 * A player's bio, current and career stats, recent games and awards.
 */
export class GetPlayerTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Missed team games after which the output suggests looking up why.
   */
  private static readonly ABSENCE_THRESHOLD = 5;

  /**
   * Tool name.
   */
  readonly name = 'get_player';

  /**
   * Tool title.
   */
  readonly title = 'Player profile';

  /**
   * Tool description.
   */
  readonly description = 'One NHL player\'s profile: bio (team, number, position, height, weight, birth, draft), current season and career stats (regular season and playoffs; skater or goalie stats as applicable), last five games, last game date and how many team games they have missed since, injury status from ESPN\'s report, and awards. Accepts a name or player ID. Optional seasonHistory="nhl" or "all" for season-by-season totals. For game-by-game stats use get_player_game_log.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Resolves the player and trims their page.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<PlayerOutput>} The profile.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<PlayerOutput> {
    const {
      players,
      web,
    } = call.services;
    const {
      playerId,
      alsoMatched,
    } = await players.resolveMatch(input.player);
    if (alsoMatched.length) {
      call.note(PlayerResolver.alsoMatchedNote(
        input.player,
        alsoMatched,
      ));
    }
    const player = call.data(await web.playerLanding(playerId));
    const featured = player.featuredStats;
    const draft = player.draftDetails;

    const output: PlayerOutput = {
      playerId: player.playerId,
      name: StatFormat.name(
        player.firstName,
        player.lastName,
      ),
      active: player.isActive,
      position: player.position,
      team: player.fullTeamName?.default ?? player.currentTeamAbbrev,
      number: player.sweaterNumber,
      shootsCatches: player.shootsCatches,
      height: StatFormat.height(player.heightInInches),
      weightLbs: player.weightInPounds,
      birthDate: player.birthDate,
      birthPlace: [
        player.birthCity?.default,
        player.birthStateProvince?.default,
        player.birthCountry,
      ].filter(Boolean).join(', ') || undefined,
      draft: draft ? `${draft.year} ${draft.teamAbbrev}, round ${draft.round}, pick ${draft.pickInRound} (${StatFormat.ordinal(draft.overallPick)} overall)` : undefined,
      hallOfFame: player.inHHOF === 1,
      currentSeason: featured ? {
        season: SeasonResolver.label(featured.season),
        regularSeason: PlayerFormat.totals(featured.regularSeason?.subSeason),
        playoffs: PlayerFormat.totals(featured.playoffs?.subSeason),
      } : undefined,
      career: {
        regularSeason: PlayerFormat.totals(player.careerTotals?.regularSeason),
        playoffs: PlayerFormat.totals(player.careerTotals?.playoffs),
      },
      lastFiveGames: (player.last5Games ?? []).map((game: PlayerRecentGame): z.infer<typeof RecentGameOutput> => ({
        gameId: game.gameId,
        date: game.gameDate,
        team: game.teamAbbrev,
        opponent: game.opponentAbbrev,
        home: game.homeRoadFlag === 'H',
        goals: game.goals,
        assists: game.assists,
        points: game.points,
        plusMinus: game.plusMinus,
        shots: game.shots,
        toi: game.toi,
        decision: game.decision,
        shotsAgainst: game.shotsAgainst,
        goalsAgainst: game.goalsAgainst,
        savePct: StatFormat.round(game.savePctg),
      })),
      awards: (player.awards ?? []).map((award: NonNullable<typeof player.awards>[number]): PlayerOutput['awards'][number] => ({
        award: award.trophy.default,
        seasons: award.seasons.map((season: { seasonId: number }): string => (SeasonResolver.label(season.seasonId))),
      })),
    };

    output.lastGameDate = output.lastFiveGames[0]?.date;
    if (player.isActive && player.currentTeamAbbrev && output.lastGameDate) {
      output.teamGamesSinceLastGame = await GetPlayerTool.teamGamesSince(
        player.currentTeamAbbrev,
        output.lastGameDate,
        call,
      );

      output.injury = await GetPlayerTool.injury(
        output.name,
        player.currentTeamAbbrev,
        call,
      );

      if (output.teamGamesSinceLastGame >= GetPlayerTool.ABSENCE_THRESHOLD) {
        call.note(output.injury ? `${output.name} hasn't played in ${player.currentTeamAbbrev}'s last ${output.teamGamesSinceLastGame} games (last game ${output.lastGameDate}); ESPN lists the player as ${output.injury.status}${output.injury.injury ? ` (${output.injury.injury})` : ''}.` : `${output.name} hasn't played in ${player.currentTeamAbbrev}'s last ${output.teamGamesSinceLastGame} games (last game ${output.lastGameDate}) and isn't on ESPN's injury report; search the web for roster news.`);
      }
    }

    if (input.seasonHistory !== 'none') {
      output.seasons = (player.seasonTotals ?? []).filter((season: PlayerSeason): boolean => (input.seasonHistory === 'all' || season.leagueAbbrev === 'NHL'))
        .filter((season: PlayerSeason): boolean => (season.gameTypeId === 2 || season.gameTypeId === 3))
        .map((season: PlayerSeason): NonNullable<PlayerOutput['seasons']>[number] => ({
          season: SeasonResolver.label(season.season),
          league: season.leagueAbbrev,
          team: season.teamName.default,
          gameType: season.gameTypeId === 3 ? 'playoffs' : 'regular',
          ...PlayerFormat.totals(season),
        }));
    }

    return output;
  }

  /**
   * The player's entry on ESPN's injury report. A failure to reach ESPN leaves it out rather than failing the call.
   *
   * @param {string} name Player name.
   * @param {string} team Team abbreviation.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<PlayerOutput['injury']>} The injury, if listed.
   */
  private static async injury(
    name: string,
    team: string,
    call: ToolCall,
  ): Promise<PlayerOutput['injury']> {
    try {
      const entry = InjuryReport.find(
        call.data(await call.services.injuries.all()),
        name,
        team,
      );

      return entry ? {
        status: entry.status,
        injury: entry.injury,
        expectedReturn: entry.expectedReturn,
        updated: entry.updated,
        summary: entry.summary,
      } : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Counts a team's completed games after a date.
   *
   * @param {string} team Team abbreviation.
   * @param {string} date Date of the player's last game.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<number>} Completed regular season and playoff games after `date`.
   */
  private static async teamGamesSince(
    team: string,
    date: string,
    call: ToolCall,
  ): Promise<number> {
    const schedule = call.data(await call.services.web.clubScheduleSeason(team));

    return schedule.games.filter((game: GameSummary): boolean => (Boolean(game.gameDate)
      && game.gameDate! > date
      && (game.gameType === 2 || game.gameType === 3)
      && CachePolicy.FINAL_STATES.has(game.gameState))).length;
  }
}
