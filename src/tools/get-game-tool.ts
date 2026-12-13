// Packages
import { z } from 'zod';

// Local Imports
import {
  GameOutput,
  GameFormat,
} from './format/game-format';
import { NhlNotFoundError } from '../nhl/nhl-errors';
import { ResolveError } from '../resolve/resolve-error';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type {
  BoxscoreTeamPlayers,
  BoxscoreSkater,
  BoxscoreGoalie,
  GameSummary,
  ShootoutAttempt,
  GameLanding,
  PlayByPlay,
  Penalty,
  Goal,
  Play,
} from '../nhl/schemas/game-schemas';
import type { PeriodDescriptor } from '../nhl/schemas/common-schemas';
import type { TeamInfo } from '../resolve/team-resolver';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_game`.
 */
const Input = z.object({
  gameId: z.number()
    .int()
    .positive()
    .optional()
    .describe('NHL game ID, e.g. 2026020486 (season start year, 2-digit game type, 4-digit game number). Pass this or `team`, not both.'),
  team: ToolInputs.team('Find this team\'s game on `date`').optional(),
  date: ToolInputs.date(),
  timezone: ToolInputs.timezone(),
  detail: z.enum([
    'summary',
    'boxscore',
    'plays',
  ])
    .default('summary')
    .describe('summary: score, scoring, three stars, penalties and team stats. boxscore: adds every player\'s stats. plays: adds the play-by-play (large; narrow it with playsPeriod and playTypes). Default summary.'),
  playsPeriod: z.number()
    .int()
    .min(1)
    .max(10)
    .optional()
    .describe('With detail="plays", only plays from this period (4 is the first overtime).'),
  playTypes: z.array(z.string())
    .optional()
    .describe('With detail="plays", only these play types, e.g. ["goal", "penalty", "shot-on-goal", "hit", "blocked-shot", "missed-shot", "giveaway", "takeaway"].'),
});

/**
 * A goal in the scoring summary.
 */
const ScoringOutput = z.object({
  period: z.string(),
  time: z.string().describe('Elapsed time in the period.'),
  team: z.string(),
  scorer: z.string(),
  scorerId: z.number(),
  scorerSeasonGoals: z.number().optional(),
  assists: z.array(z.string()),
  strength: z.string()
    .optional()
    .describe('EV, PP or SH.'),
  shotType: z.string().optional(),
  modifier: z.string()
    .optional()
    .describe('Set for unusual goals, e.g. empty-net or penalty-shot.'),
  awayScore: z.number(),
  homeScore: z.number(),
});

/**
 * A skater's line in the boxscore.
 */
const SkaterLineOutput = z.object({
  playerId: z.number(),
  name: z.string(),
  number: z.number().optional(),
  position: z.string(),
  goals: z.number(),
  assists: z.number(),
  points: z.number(),
  plusMinus: z.number(),
  pim: z.number(),
  shots: z.number(),
  hits: z.number().optional(),
  blockedShots: z.number().optional(),
  toi: z.string(),
  faceoffPct: z.number().optional(),
});

/**
 * A goalie's line in the boxscore.
 */
const GoalieLineOutput = z.object({
  playerId: z.number(),
  name: z.string(),
  number: z.number().optional(),
  shotsAgainst: z.number().optional(),
  saves: z.number().optional(),
  goalsAgainst: z.number().optional(),
  savePct: z.number().optional(),
  toi: z.string(),
  decision: z.string()
    .optional()
    .describe('W, L or O (overtime loss).'),
  starter: z.boolean().optional(),
});

/**
 * One team's players in the boxscore.
 */
const TeamPlayersOutput = z.object({
  skaters: z.array(SkaterLineOutput),
  goalies: z.array(GoalieLineOutput),
});

/**
 * Output of `get_game`.
 */
const Output = z.object({
  game: GameOutput,
  scoring: z.array(ScoringOutput),
  threeStars: z.array(z.object({
    star: z.number(),
    playerId: z.number(),
    name: z.string(),
    team: z.string(),
    position: z.string().optional(),
    goals: z.number().optional(),
    assists: z.number().optional(),
    points: z.number().optional(),
  })),
  penalties: z.array(z.object({
    period: z.string(),
    time: z.string(),
    team: z.string(),
    player: z.string().optional(),
    drawnBy: z.string().optional(),
    servedBy: z.string()
      .optional()
      .describe('Who served a bench penalty.'),
    infraction: z.string(),
    minutes: z.number(),
  })),
  shootout: z.array(z.object({
    team: z.string(),
    player: z.string(),
    result: z.string(),
    gameWinner: z.boolean().optional(),
  }))
    .optional()
    .describe('Shootout attempts in order, when the game went to a shootout.'),
  teamStats: z.array(z.object({
    category: z.string(),
    away: z.union([
      z.number(),
      z.string(),
    ]),
    home: z.union([
      z.number(),
      z.string(),
    ]),
  })),
  players: z.object({
    away: TeamPlayersOutput,
    home: TeamPlayersOutput,
  }).optional(),
  plays: z.array(z.object({
    period: z.string(),
    time: z.string(),
    type: z.string(),
    team: z.string().optional(),
    players: z.record(
      z.string(),
      z.string(),
    ).describe('Players involved, by role, e.g. { scoring: "Mark Stone", assist1: "Jack Eichel" }.'),
    detail: z.string()
      .optional()
      .describe('Shot type, or penalty and minutes.'),
  })).optional(),
});

/**
 * Inferred output type.
 */
type GameOutputData = z.infer<typeof Output>;

/**
 * Play types left out of the play-by-play because they add volume without much meaning.
 */
const SKIPPED_PLAYS: ReadonlySet<string> = new Set([
  'faceoff',
  'stoppage',
  'period-start',
  'period-end',
  'game-end',
  'delayed-penalty',
  'shootout-complete',
]);

/**
 * Everything about one game: score, scoring summary, three stars, penalties, team stats, and optionally player stats and play-by-play.
 */
export class GetGameTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Shape of an NHL game ID: season start year, game type, game number.
   */
  static readonly GAME_ID = /^\d{4}0[1-4]\d{4}$/;

  /**
   * Tool name.
   */
  readonly name = 'get_game';

  /**
   * Tool title.
   */
  readonly title = 'Game details';

  /**
   * Tool description.
   */
  readonly description = 'Details for one NHL game: score and state, scoring summary (scorer, assists, strength, time), three stars, penalties and team stats (shots, faceoffs, power play, hits). Find the game by gameId, or by team plus date (default today). detail="boxscore" adds every player\'s stats; detail="plays" also adds the play-by-play, which is large unless filtered by playsPeriod or playTypes. Use for "who scored in the Leafs game", "how did McDavid do last night", "recap yesterday\'s Bruins game".';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Finds the game and assembles the requested detail.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<GameOutputData>} The game.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<GameOutputData> {
    const {
      dates,
      web,
    } = call.services;
    const timezone = dates.zone(input.timezone);
    if (input.gameId !== undefined && !GetGameTool.GAME_ID.test(String(input.gameId))) {
      throw new ResolveError(`${input.gameId} is not an NHL game ID. IDs have 10 digits: season start year, game type (01 preseason, 02 regular, 03 playoffs, 04 all-star) and game number, e.g. 2026020486. Or pass team and date instead.`);
    }

    const gameId = input.gameId ?? await GetGameTool.findGame(
      input,
      timezone,
      call,
    );
    const landing = await GetGameTool.landing(
      gameId,
      call,
    );

    if (input.gameId !== undefined && input.team !== undefined) {
      const team = await call.services.teams.resolve(input.team);

      if (!GetGameTool.involves(
        landing as GameSummary,
        team,
      )) {
        throw new ResolveError(`Game ${gameId} is ${landing.awayTeam.abbrev} @ ${landing.homeTeam.abbrev}; ${team.abbrev} didn't play in it. Pass gameId or team, not both.`);
      }
    }

    const [
      names,
      rail,
      box,
      feed,
    ] = await Promise.all([
      call.teamNames(),
      web.rightRail(
        gameId,
        landing.gameState,
      ),
      input.detail === 'summary' ? undefined : web.boxscore(gameId),
      input.detail === 'plays' ? web.playByPlay(gameId) : undefined,
    ]);
    const rightRail = call.data(rail);

    const fullNames = GetGameTool.fullNames(landing);
    const output: GameOutputData = {
      game: GameFormat.game(
        landing as GameSummary,
        {
          dates,
          timezone,
          names,
        },
      ),
      scoring: GetGameTool.scoring(landing),
      threeStars: (landing.summary?.threeStars ?? []).map((star: NonNullable<NonNullable<GameLanding['summary']>['threeStars']>[number]): GameOutputData['threeStars'][number] => ({
        star: star.star,
        playerId: star.playerId,
        name: fullNames.get(star.playerId) ?? star.name.default,
        team: star.teamAbbrev,
        position: star.position,
        goals: star.goals,
        assists: star.assists,
        points: star.points,
      })),
      penalties: GetGameTool.penalties(landing),
      teamStats: (rightRail.teamGameStats ?? []).map((stat: { category: string, awayValue: number | string, homeValue: number | string }): GameOutputData['teamStats'][number] => ({
        category: stat.category,
        away: typeof stat.awayValue === 'number' ? StatFormat.round(stat.awayValue)! : stat.awayValue,
        home: typeof stat.homeValue === 'number' ? StatFormat.round(stat.homeValue)! : stat.homeValue,
      })),
    };

    const shootout = landing.summary?.shootout?.events;
    if (shootout?.length) {
      output.shootout = shootout.map((attempt: ShootoutAttempt): NonNullable<GameOutputData['shootout']>[number] => ({
        team: attempt.teamAbbrev.default,
        player: StatFormat.name(
          attempt.firstName,
          attempt.lastName,
        ),
        result: attempt.result,
        gameWinner: attempt.gameWinner || undefined,
      }));
    }

    if (output.game.state === 'scheduled' || output.game.state === 'pregame') {
      call.note('This game has not started; scoring, three stars, penalties and team stats fill in once it does.');
    } else if (output.game.state === 'postponed' || output.game.state === 'cancelled') {
      call.note(`This game was ${output.game.state}.`);
    }

    if (box) {
      const boxscore = call.data(box);

      if (boxscore.playerByGameStats) {
        output.players = {
          away: GetGameTool.teamPlayers(boxscore.playerByGameStats.awayTeam),
          home: GetGameTool.teamPlayers(boxscore.playerByGameStats.homeTeam),
        };
      }
    }

    if (feed) {
      const plays = call.data(feed);
      const known = new Set(plays.plays.map((play: Play): string => (play.typeDescKey)));
      const unknown = input.playTypes?.filter((type: string): boolean => (!known.has(type))) ?? [];

      if (unknown.length) {
        call.note(`No plays of type ${unknown.join(', ')} in this game. Types in it: ${[...known].sort().join(', ')}.`);
      }

      output.plays = GetGameTool.plays(
        plays,
        input.playsPeriod,
        input.playTypes,
      );
    }

    return output;
  }

  /**
   * Finds a team's game on a date, or explains which games are nearby.
   *
   * @param {{ team?: string, date?: string }} input Team and optional date.
   * @param {string} timezone Zone for relative dates.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<number>} The game ID.
   */
  static async findGame(
    input: { team?: string, date?: string },
    timezone: string,
    call: ToolCall,
  ): Promise<number> {
    if (!input.team) {
      throw new ResolveError('Pass either gameId, or team (with an optional date, default today).');
    }

    const {
      dates,
      teams,
      web,
    } = call.services;
    const team = await teams.resolve(input.team);
    const date = dates.resolve(
      input.date,
      timezone,
    );

    const score = call.data(await web.score(date));
    const game = score.games.find((candidate: GameSummary): boolean => (GetGameTool.involves(
      candidate,
      team,
    )));
    if (game) {
      return game.id;
    }

    throw new ResolveError(`${team.abbrev} has no game on ${date}. ${await GetGameTool.nearestGames(
      team,
      date,
      call,
    )}`);
  }

  /**
   * Describes a team's closest games before and after a date.
   *
   * @param {TeamInfo} team The team.
   * @param {string} date Date that had no game.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<string>} A hint sentence, or an empty string.
   */
  private static async nearestGames(
    team: TeamInfo,
    date: string,
    call: ToolCall,
  ): Promise<string> {
    if (!team.active) {
      return '';
    }

    const schedule = call.data(await call.services.web.clubScheduleSeason(team.abbrev));
    const listed = schedule.games.filter((game: GameSummary): boolean => (Boolean(game.gameDate)));
    const before = listed.filter((game: GameSummary): boolean => (game.gameDate! < date)).at(-1);
    const after = listed.find((game: GameSummary): boolean => (game.gameDate! > date));
    const hints = [
      before,
      after,
    ].filter((game: GameSummary | undefined): game is GameSummary => (Boolean(game)))
      .map((game: GameSummary): string => (`${game.gameDate} ${game.homeTeam.abbrev === team.abbrev ? `vs ${game.awayTeam.abbrev}` : `@ ${game.homeTeam.abbrev}`} (gameId ${game.id})`));

    return hints.length ? `Nearest ${team.abbrev} games: ${hints.join('; ')}.` : '';
  }

  /**
   * Whether a team plays in a game.
   *
   * @param {GameSummary} game Game to check.
   * @param {TeamInfo} team Team to look for.
   * @returns {boolean} True when the team is home or away.
   */
  private static involves(
    game: GameSummary,
    team: TeamInfo,
  ): boolean {
    return game.awayTeam.abbrev === team.abbrev || game.homeTeam.abbrev === team.abbrev;
  }

  /**
   * Fetches the landing page, explaining a missing game.
   *
   * @param {number} gameId Game to fetch.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<GameLanding>} Landing data.
   */
  private static async landing(
    gameId: number,
    call: ToolCall,
  ): Promise<GameLanding> {
    try {
      return call.data(await call.services.web.gameLanding(gameId));
    } catch (error) {
      if (error instanceof NhlNotFoundError) {
        throw new ResolveError(`No NHL game with ID ${gameId}. Find IDs with get_scores, get_schedule or get_team_schedule, or pass team and date instead.`);
      }

      throw error;
    }
  }

  /**
   * A player's full name, falling back to the abbreviated one.
   *
   * @param {Goal | Goal['assists'][number]} player Scorer or assister.
   * @returns {string} e.g. `Connor McDavid`.
   */
  private static displayName(player: Goal | Goal['assists'][number]): string {
    return StatFormat.name(
      player.firstName,
      player.lastName,
    ) || player.name.default;
  }

  /**
   * Full names of everyone in the scoring summary, by player ID.
   *
   * @param {GameLanding} landing Gamecenter landing data.
   * @returns {Map<number, string>} Names by ID.
   */
  private static fullNames(landing: GameLanding): Map<number, string> {
    const names = new Map<number, string>();

    for (const period of landing.summary?.scoring ?? []) {
      for (const goal of period.goals) {
        for (const player of [
          goal,
          ...goal.assists,
        ]) {
          names.set(
            player.playerId,
            GetGameTool.displayName(player),
          );
        }
      }
    }

    return names;
  }

  /**
   * Flattens the scoring summary.
   *
   * @param {GameLanding} landing Gamecenter landing data.
   * @returns {GameOutputData['scoring']} Goals in order.
   */
  private static scoring(landing: GameLanding): GameOutputData['scoring'] {
    return (landing.summary?.scoring ?? []).flatMap((period: { periodDescriptor: PeriodDescriptor, goals: Goal[] }): GameOutputData['scoring'] => (period.goals.map((goal: Goal): GameOutputData['scoring'][number] => ({
      period: GameFormat.period(
        period.periodDescriptor,
        landing.gameType,
      ),
      time: goal.timeInPeriod,
      team: goal.teamAbbrev.default,
      scorer: GetGameTool.displayName(goal),
      scorerId: goal.playerId,
      scorerSeasonGoals: goal.goalsToDate,
      assists: goal.assists.map((assist: Goal['assists'][number]): string => (GetGameTool.displayName(assist))),
      strength: goal.strength?.toUpperCase(),
      shotType: goal.shotType,
      modifier: goal.goalModifier && goal.goalModifier !== 'none' ? goal.goalModifier : undefined,
      awayScore: goal.awayScore,
      homeScore: goal.homeScore,
    }))));
  }

  /**
   * Flattens the penalty summary.
   *
   * @param {GameLanding} landing Gamecenter landing data.
   * @returns {GameOutputData['penalties']} Penalties in order.
   */
  private static penalties(landing: GameLanding): GameOutputData['penalties'] {
    return (landing.summary?.penalties ?? []).flatMap((period: { periodDescriptor: PeriodDescriptor, penalties: Penalty[] }): GameOutputData['penalties'] => (period.penalties.map((penalty: Penalty): GameOutputData['penalties'][number] => ({
      period: GameFormat.period(
        period.periodDescriptor,
        landing.gameType,
      ),
      time: penalty.timeInPeriod,
      team: penalty.teamAbbrev.default,
      player: penalty.committedByPlayer ? StatFormat.name(
        penalty.committedByPlayer.firstName,
        penalty.committedByPlayer.lastName,
      ) : undefined,
      drawnBy: penalty.drawnBy ? StatFormat.name(
        penalty.drawnBy.firstName,
        penalty.drawnBy.lastName,
      ) : undefined,
      servedBy: penalty.servedBy?.default,
      infraction: penalty.descKey,
      minutes: penalty.duration,
    }))));
  }

  /**
   * Trims one team's boxscore players.
   *
   * @param {BoxscoreTeamPlayers} team Boxscore players.
   * @returns {z.infer<typeof TeamPlayersOutput>} Skater and goalie lines.
   */
  private static teamPlayers(team: BoxscoreTeamPlayers): z.infer<typeof TeamPlayersOutput> {
    return {
      skaters: [
        ...team.forwards,
        ...team.defense,
      ].map((skater: BoxscoreSkater): z.infer<typeof SkaterLineOutput> => ({
        playerId: skater.playerId,
        name: skater.name.default,
        number: skater.sweaterNumber,
        position: skater.position,
        goals: skater.goals,
        assists: skater.assists,
        points: skater.points,
        plusMinus: skater.plusMinus,
        pim: skater.pim,
        shots: skater.sog,
        hits: skater.hits,
        blockedShots: skater.blockedShots,
        toi: skater.toi,
        faceoffPct: skater.faceoffWinningPctg ? StatFormat.round(skater.faceoffWinningPctg) : undefined,
      })),
      goalies: team.goalies.map((goalie: BoxscoreGoalie): z.infer<typeof GoalieLineOutput> => ({
        playerId: goalie.playerId,
        name: goalie.name.default,
        number: goalie.sweaterNumber,
        shotsAgainst: goalie.shotsAgainst,
        saves: goalie.saves,
        goalsAgainst: goalie.goalsAgainst,
        savePct: StatFormat.round(goalie.savePctg),
        toi: goalie.toi,
        decision: goalie.decision,
        starter: goalie.starter,
      })),
    };
  }

  /**
   * Trims the play-by-play to meaningful events with player names.
   *
   * @param {PlayByPlay} feed Play-by-play data.
   * @param {number} [period] Only this period.
   * @param {string[]} [types] Only these play types.
   * @returns {NonNullable<GameOutputData['plays']>} Events in order.
   */
  private static plays(
    feed: PlayByPlay,
    period?: number,
    types?: string[],
  ): NonNullable<GameOutputData['plays']> {
    const players = new Map(feed.rosterSpots.map((spot: PlayByPlay['rosterSpots'][number]): [number, string] => ([
      spot.playerId,
      StatFormat.name(
        spot.firstName,
        spot.lastName,
      ),
    ])));
    const teams = new Map([
      [
        feed.awayTeam.id,
        feed.awayTeam.abbrev,
      ],
      [
        feed.homeTeam.id,
        feed.homeTeam.abbrev,
      ],
    ]);

    return feed.plays.filter((play: Play): boolean => (types ? types.includes(play.typeDescKey) : !SKIPPED_PLAYS.has(play.typeDescKey)))
      .filter((play: Play): boolean => (period === undefined || play.periodDescriptor.number === period))
      .map((play: Play): NonNullable<GameOutputData['plays']>[number] => {
        const details = play.details ?? {};
        const involved: Record<string, string> = {};

        for (const [
          key,
          value,
        ] of Object.entries(details)) {
          const role = /^(.+?)(?:PlayerId|Id)$/.exec(key)?.[1];

          if (role && role !== 'eventOwnerTeam' && typeof value === 'number' && players.has(value)) {
            involved[role] = players.get(value)!;
          }
        }

        return {
          period: GameFormat.period(
            play.periodDescriptor,
            feed.gameType,
          ),
          time: play.timeInPeriod,
          type: play.typeDescKey,
          team: typeof details.eventOwnerTeamId === 'number' ? teams.get(details.eventOwnerTeamId) : undefined,
          players: involved,
          detail: GetGameTool.playDetail(details),
        };
      });
  }

  /**
   * Short extra detail for a play.
   *
   * @param {Record<string, unknown>} details Play details.
   * @returns {string | undefined} Shot type, or penalty and minutes.
   */
  private static playDetail(details: Record<string, unknown>): string | undefined {
    if (typeof details.descKey === 'string') {
      return typeof details.duration === 'number' ? `${details.descKey} (${details.duration} min)` : details.descKey;
    }

    return typeof details.shotType === 'string' ? details.shotType : undefined;
  }
}
