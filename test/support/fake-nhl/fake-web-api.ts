// Local Imports
import { FakeRandom } from './fake-random';
import { FakeLeague } from './fake-league';
import { FakeStats } from './fake-stats';
import { FakeWebExtras } from './fake-web-extras';

// Types
import type {
  FakeShootoutAttempt,
  FakeStanding,
  FakePenalty,
  FakePlayer,
  FakeResult,
  FakeGoal,
  FakeGame,
  FakeLine,
  FakeTeam,
} from './fake-league';
import type {
  FakeLogEntry,
  FakeTotals,
} from './fake-stats';

/**
 * A fake HTTP response.
 */
export interface FakeResponse {
  /**
   * HTTP status.
   */
  status: number;

  /**
   * JSON body, or text.
   */
  body: unknown;
}

/**
 * A route: URL pattern and the handler for its captures.
 */
type Route = [RegExp, (...captures: string[]) => FakeResponse];

/**
 * A playoff series in a generated bracket.
 */
interface FakeSeries {
  letter: string;
  round: number;
  top: FakeTeam;
  bottom: FakeTeam;
  topWins: number;
  bottomWins: number;
}

/**
 * Serves `api-web.nhle.com` and the player search API from the fake league.
 */
export class FakeWebApi {
  /**
   * Routes under `https://api-web.nhle.com/v1/`.
   */
  private static readonly ROUTES: readonly Route[] = [
    [/^season$/, (): FakeResponse => (FakeWebApi.ok(FakeWebApi.seasonList()))],
    [/^score\/(\d{4}-\d{2}-\d{2})$/, (date: string): FakeResponse => (FakeWebApi.ok(FakeWebApi.score(date)))],
    [/^schedule\/playoff-series\/(\d{8})\/([a-o])$/, (season: string, letter: string): FakeResponse => (FakeWebApi.playoffSeries(Number(season), letter))],
    [/^schedule\/(\d{4}-\d{2}-\d{2})$/, (date: string): FakeResponse => (FakeWebApi.ok(FakeWebApi.schedule(date)))],
    [/^gamecenter\/(\d+)\/(landing|boxscore|right-rail|play-by-play)$/, (id: string, view: string): FakeResponse => (FakeWebApi.gamecenter(Number(id), view))],
    [/^standings\/(now|\d{4}-\d{2}-\d{2})$/, (date: string): FakeResponse => (FakeWebApi.ok(FakeWebApi.standings(date === 'now' ? FakeLeague.TODAY : date)))],
    [/^roster\/([A-Z]{3})\/(current|\d{8})$/, (team: string, season: string): FakeResponse => (FakeWebApi.roster(team, season))],
    [/^club-schedule-season\/([A-Z]{3})\/(now|\d{8})$/, (team: string, season: string): FakeResponse => (FakeWebApi.clubSchedule(team, season, undefined))],
    [/^club-schedule\/([A-Z]{3})\/month\/(now|\d{4}-\d{2})$/, (team: string, month: string): FakeResponse => (FakeWebApi.clubSchedule(team, 'now', month === 'now' ? FakeLeague.TODAY.slice(0, 7) : month))],
    [/^club-stats\/([A-Z]{3})\/(\d{8})\/([23])$/, (team: string, season: string, gameType: string): FakeResponse => (FakeWebApi.clubStats(team, Number(season), Number(gameType)))],
    [/^player\/(\d+)\/landing$/, (id: string): FakeResponse => (FakeWebApi.playerLanding(Number(id)))],
    [/^player\/(\d+)\/game-log\/(\d{8})\/([23])$/, (id: string, season: string, gameType: string): FakeResponse => (FakeWebApi.gameLog(Number(id), Number(season), Number(gameType)))],
    [/^playoff-bracket\/(\d{4})$/, (year: string): FakeResponse => (FakeWebApi.playoffBracket(Number(year)))],
    [/^draft\/rankings\/(?:now|(\d{4})\/(\d))$/, (year: string | undefined): FakeResponse => (FakeWebApi.ok(FakeWebApi.draftRankings(Number(year ?? 2027))))],
    [/^draft\/picks\/(?:now|(\d{4})\/(all|\d+))$/, (year: string | undefined, round: string | undefined): FakeResponse => (FakeWebApi.draftPicks(Number(year ?? 2026), round ?? 'all'))],
  ];

  /**
   * Infractions that NHL play-by-play marks as shots on goal.
   */
  private static readonly SHOT_TYPES = ['wrist', 'snap', 'slap', 'backhand'];

  /**
   * Fake amateur leagues.
   */
  private static readonly LEAGUES = ['OHL', 'WHL', 'QMJHL', 'USHL', 'SHL', 'Liiga'];

  /**
   * Answers a request.
   *
   * @param {URL} url Request URL.
   * @returns {FakeResponse | undefined} The response, or undefined if no route matches.
   */
  static respond(url: URL): FakeResponse | undefined {
    if (url.hostname === 'search.d3.nhle.com') {
      return FakeWebApi.ok(FakeWebApi.search(url.searchParams));
    }

    const path = url.pathname.replace(
      /^\/v1\//,
      '',
    );
    const extra = FakeWebExtras.respond(
      path,
      url.searchParams,
    );
    if (extra) {
      return extra;
    }

    for (const [pattern, handler] of FakeWebApi.ROUTES) {
      const match = pattern.exec(path);
      if (match) {
        return handler(...match.slice(1));
      }
    }

    return undefined;
  }

  /**
   * A 200 response.
   *
   * @param {unknown} body Body.
   * @returns {FakeResponse} The response.
   */
  static ok(body: unknown): FakeResponse {
    return {
      status: 200,
      body,
    };
  }

  /**
   * A 404 response.
   *
   * @returns {FakeResponse} The response.
   */
  static notFound(): FakeResponse {
    return {
      status: 404,
      body: 'Not Found',
    };
  }

  /**
   * Every season ID from 1917-18 to the current one, without the 2004-05 lockout.
   *
   * @returns {number[]} Season IDs.
   */
  private static seasonList(): number[] {
    const seasons: number[] = [];

    for (let start = 1917; start <= 2026; start++) {
      if (start !== 2004) {
        seasons.push((start * 10000) + start + 1);
      }
    }

    return seasons;
  }

  /**
   * A localized string.
   *
   * @param {string} value Text.
   * @returns {{ default: string }} The localized string.
   */
  private static text(value: string): { default: string } {
    return {
      default: value,
    };
  }

  /**
   * A player's short name, e.g. "A. Mercer".
   *
   * @param {number} id Player ID.
   * @returns {{ default: string }} The name.
   */
  private static shortName(id: number): { default: string } {
    const player = FakeLeague.player(id)!;

    return FakeWebApi.text(`${player.first[0]}. ${player.last}`);
  }

  /**
   * A player's first and last name fields.
   *
   * @param {number} id Player ID.
   * @returns {{ firstName: { default: string }, lastName: { default: string } }} The names.
   */
  private static names(id: number): { firstName: { default: string }, lastName: { default: string } } {
    const player = FakeLeague.player(id)!;

    return {
      firstName: FakeWebApi.text(player.first),
      lastName: FakeWebApi.text(player.last),
    };
  }

  /**
   * Seconds as mm:ss.
   *
   * @param {number} seconds Seconds.
   * @returns {string} The time.
   */
  private static toi(seconds: number): string {
    return `${String(Math.floor(seconds / 60)).padStart(
      2,
      '0',
    )}:${String(seconds % 60).padStart(
      2,
      '0',
    )}`;
  }

  /**
   * A game as it appears in scores and schedules.
   *
   * @param {FakeGame} game The game.
   * @returns {Record<string, unknown>} The summary.
   */
  private static summary(game: FakeGame): Record<string, unknown> {
    const result = FakeLeague.result(game);
    const side = (abbrev: string, score?: number, sog?: number): Record<string, unknown> => {
      const team = FakeLeague.team(abbrev)!;

      return {
        id: team.id,
        abbrev,
        commonName: FakeWebApi.text(team.common),
        placeName: FakeWebApi.text(team.place),
        score,
        sog,
      };
    };

    return {
      id: game.id,
      season: game.season,
      gameType: game.gameType,
      gameDate: game.date,
      venue: FakeWebApi.text(`${FakeLeague.team(game.home)!.place} Arena`),
      startTimeUTC: `${FakeLeague.addDays(
        game.date,
        1,
      )}T00:00:00Z`,
      venueTimezone: 'America/New_York',
      gameState: result ? 'OFF' : 'FUT',
      gameScheduleState: 'OK',
      tvBroadcasts: [
        {
          network: 'FAKE1',
          countryCode: 'US',
          market: 'N',
        },
        {
          network: `${game.home}TV`,
          countryCode: 'CA',
          market: 'H',
        },
      ],
      awayTeam: side(
        game.away,
        result?.awayScore,
        result?.awaySog,
      ),
      homeTeam: side(
        game.home,
        result?.homeScore,
        result?.homeSog,
      ),
      periodDescriptor: result ? {
        number: {
          REG: 3,
          OT: 4,
          SO: 5,
        }[result.endedIn],
        periodType: result.endedIn,
        maxRegulationPeriods: 3,
      } : undefined,
      gameOutcome: result ? {
        lastPeriodType: result.endedIn,
      } : undefined,
    };
  }

  /**
   * Scores for a date.
   *
   * @param {string} date YYYY-MM-DD.
   * @returns {Record<string, unknown>} The scores.
   */
  private static score(date: string): Record<string, unknown> {
    return {
      prevDate: FakeLeague.addDays(
        date,
        -1,
      ),
      currentDate: date,
      nextDate: FakeLeague.addDays(
        date,
        1,
      ),
      games: FakeLeague.games().filter((game: FakeGame): boolean => (game.date === date))
        .map((game: FakeGame): Record<string, unknown> => (FakeWebApi.summary(game))),
    };
  }

  /**
   * The week of games starting on a date.
   *
   * @param {string} date YYYY-MM-DD.
   * @returns {Record<string, unknown>} The schedule.
   */
  private static schedule(date: string): Record<string, unknown> {
    const games = FakeLeague.games();

    return {
      regularSeasonStartDate: games.find((game: FakeGame): boolean => (game.gameType === 2))!.date,
      regularSeasonEndDate: games.at(-1)!.date,
      gameWeek: Array.from(
        {
          length: 7,
        },
        (_: unknown, index: number): Record<string, unknown> => {
          const day = FakeLeague.addDays(
            date,
            index,
          );
          const listed = games.filter((game: FakeGame): boolean => (game.date === day));

          return {
            date: day,
            numberOfGames: listed.length,
            games: listed.map((game: FakeGame): Record<string, unknown> => (FakeWebApi.summary(game))),
          };
        },
      ),
    };
  }

  /**
   * One gamecenter view of a game.
   *
   * @param {number} id Game ID.
   * @param {string} view landing, boxscore, right-rail or play-by-play.
   * @returns {FakeResponse} The response.
   */
  private static gamecenter(
    id: number,
    view: string,
  ): FakeResponse {
    const game = FakeLeague.game(id);
    if (!game) {
      return FakeWebApi.notFound();
    }

    const result = FakeLeague.result(game);
    const summary = FakeWebApi.summary(game);

    switch (view) {
      case 'landing':
        return FakeWebApi.ok({
          ...summary,
          summary: result ? FakeWebApi.landingSummary(result) : undefined,
        });
      case 'boxscore':
        return FakeWebApi.ok({
          ...summary,
          playerByGameStats: result ? {
            awayTeam: FakeWebApi.boxscoreTeam(
              result,
              'away',
            ),
            homeTeam: FakeWebApi.boxscoreTeam(
              result,
              'home',
            ),
          } : undefined,
        });
      case 'right-rail':
        return FakeWebApi.ok(result ? {
          teamGameStats: FakeWebApi.teamGameStats(result),
        } : {});
      default:
        return FakeWebApi.ok({
          ...summary,
          plays: result ? FakeWebApi.plays(result) : [],
          rosterSpots: result ? [
            ...result.dressed.away,
            ...result.dressed.home,
          ].map((playerId: number): Record<string, unknown> => ({
            playerId,
            teamId: FakeLeague.team(FakeLeague.player(playerId)!.team!)!.id,
            sweaterNumber: FakeLeague.player(playerId)!.number,
            positionCode: FakeLeague.player(playerId)!.position,
            ...FakeWebApi.names(playerId),
          })) : [],
        });
    }
  }

  /**
   * Goals a player has scored this season up to and including a game.
   *
   * @param {number} playerId Player ID.
   * @param {FakeGame} game The game.
   * @param {'goals' | 'assists'} stat Stat to count.
   * @returns {number} The count.
   */
  private static toDate(
    playerId: number,
    game: FakeGame,
    stat: 'goals' | 'assists',
  ): number {
    return FakeStats.log(
      FakeLeague.player(playerId)!,
      game.season,
      game.gameType,
    ).filter((entry: FakeLogEntry): boolean => (entry.gameDate <= game.date))
      .reduce((total: number, entry: FakeLogEntry): number => (total + entry.line[stat]), 0);
  }

  /**
   * The landing page summary: scoring, three stars, penalties and shootout.
   *
   * @param {FakeResult} result Game result.
   * @returns {Record<string, unknown>} The summary.
   */
  private static landingSummary(result: FakeResult): Record<string, unknown> {
    const periods = result.endedIn === 'REG' ? [1, 2, 3] : [1, 2, 3, 4];
    const stars = [...result.lines.values()].filter((line: FakeLine): boolean => (line.shotsAgainst === undefined))
      .sort((a: FakeLine, b: FakeLine): number => ((b.goals + b.assists) - (a.goals + a.assists) || b.goals - a.goals || b.shots - a.shots || a.playerId - b.playerId))
      .slice(
        0,
        3,
      );

    return {
      scoring: periods.map((period: number): Record<string, unknown> => ({
        periodDescriptor: {
          number: period,
          periodType: period === 4 ? 'OT' : 'REG',
        },
        goals: result.goals.filter((goal: FakeGoal): boolean => (goal.period === period))
          .map((goal: FakeGoal): Record<string, unknown> => ({
            timeInPeriod: goal.time,
            strength: goal.strength,
            playerId: goal.scorer,
            ...FakeWebApi.names(goal.scorer),
            name: FakeWebApi.shortName(goal.scorer),
            teamAbbrev: FakeWebApi.text(goal.team),
            goalsToDate: FakeWebApi.toDate(
              goal.scorer,
              result.game,
              'goals',
            ),
            awayScore: goal.awayScore,
            homeScore: goal.homeScore,
            shotType: goal.shotType,
            goalModifier: 'none',
            assists: goal.assists.map((assist: number): Record<string, unknown> => ({
              playerId: assist,
              ...FakeWebApi.names(assist),
              name: FakeWebApi.shortName(assist),
              assistsToDate: FakeWebApi.toDate(
                assist,
                result.game,
                'assists',
              ),
            })),
          })),
      })),
      threeStars: stars.map((line: FakeLine, index: number): Record<string, unknown> => ({
        star: index + 1,
        playerId: line.playerId,
        teamAbbrev: line.team,
        name: FakeWebApi.shortName(line.playerId),
        position: FakeLeague.player(line.playerId)!.position,
        goals: line.goals,
        assists: line.assists,
        points: line.goals + line.assists,
      })),
      penalties: [1, 2, 3].map((period: number): Record<string, unknown> => ({
        periodDescriptor: {
          number: period,
          periodType: 'REG',
        },
        penalties: result.penalties.filter((penalty: FakePenalty): boolean => (penalty.period === period))
          .map((penalty: FakePenalty): Record<string, unknown> => ({
            timeInPeriod: penalty.time,
            type: penalty.type,
            duration: penalty.duration,
            descKey: penalty.descKey,
            teamAbbrev: FakeWebApi.text(penalty.team),
            committedByPlayer: penalty.player ? FakeWebApi.names(penalty.player) : undefined,
            drawnBy: penalty.drawnBy ? FakeWebApi.names(penalty.drawnBy) : undefined,
            servedBy: penalty.servedBy ? FakeWebApi.shortName(penalty.servedBy) : undefined,
          })),
      })),
      shootout: result.shootout.length ? {
        events: result.shootout.map((attempt: FakeShootoutAttempt): Record<string, unknown> => ({
          sequence: attempt.sequence,
          playerId: attempt.player,
          teamAbbrev: FakeWebApi.text(attempt.team),
          ...FakeWebApi.names(attempt.player),
          result: attempt.scored ? 'goal' : 'save',
          gameWinner: attempt.gameWinner,
        })),
      } : undefined,
    };
  }

  /**
   * One team's boxscore.
   *
   * @param {FakeResult} result Game result.
   * @param {'away' | 'home'} side Which team.
   * @returns {Record<string, unknown>} Forwards, defense and goalies.
   */
  private static boxscoreTeam(
    result: FakeResult,
    side: 'away' | 'home',
  ): Record<string, unknown> {
    const dressed = result.dressed[side];
    const skater = (playerId: number): Record<string, unknown> => {
      const line = result.lines.get(playerId)!;
      const player = FakeLeague.player(playerId)!;

      return {
        playerId,
        sweaterNumber: player.number,
        name: FakeWebApi.shortName(playerId),
        position: player.position,
        goals: line.goals,
        assists: line.assists,
        points: line.goals + line.assists,
        plusMinus: line.plusMinus,
        pim: line.pim,
        hits: line.hits,
        powerPlayGoals: line.powerPlayGoals,
        sog: line.shots,
        faceoffWinningPctg: line.faceoffPct ?? 0,
        toi: FakeWebApi.toi(line.toi),
        blockedShots: line.blockedShots,
        shifts: line.shifts,
        giveaways: line.giveaways,
        takeaways: line.takeaways,
      };
    };

    return {
      forwards: dressed.slice(
        0,
        12,
      ).map(skater),
      defense: dressed.slice(
        12,
        18,
      ).map(skater),
      goalies: dressed.slice(18).map((playerId: number): Record<string, unknown> => {
        const line = result.lines.get(playerId)!;

        return {
          playerId,
          sweaterNumber: FakeLeague.player(playerId)!.number,
          name: FakeWebApi.shortName(playerId),
          shotsAgainst: line.shotsAgainst,
          saves: line.shotsAgainst! - line.goalsAgainst!,
          goalsAgainst: line.goalsAgainst,
          savePctg: line.shotsAgainst ? (line.shotsAgainst - line.goalsAgainst!) / line.shotsAgainst : undefined,
          toi: FakeWebApi.toi(line.toi),
          starter: line.starter,
          decision: line.decision,
        };
      }),
    };
  }

  /**
   * Team totals for the right rail.
   *
   * @param {FakeResult} result Game result.
   * @returns {Record<string, unknown>[]} The stats.
   */
  private static teamGameStats(result: FakeResult): Record<string, unknown>[] {
    const { game } = result;
    const total = (team: string, key: 'hits' | 'blockedShots' | 'giveaways' | 'takeaways' | 'pim'): number => ([...result.lines.values()].filter((line: FakeLine): boolean => (line.team === team))
      .reduce((sum: number, line: FakeLine): number => (sum + line[key]), 0));
    const powerPlay = (team: string, opponent: string): [number, number] => ([
      result.goals.filter((goal: FakeGoal): boolean => (goal.team === team && goal.strength === 'pp')).length,
      result.penalties.filter((penalty: FakePenalty): boolean => (penalty.team === opponent)).length,
    ]);
    const [awayGoals, awayChances] = powerPlay(
      game.away,
      game.home,
    );
    const [homeGoals, homeChances] = powerPlay(
      game.home,
      game.away,
    );
    const faceoffs = new FakeRandom(
      'faceoffs',
      game.id,
    ).int(
      40,
      60,
    ) / 100;
    const stat = (category: string, awayValue: number | string, homeValue: number | string): Record<string, unknown> => ({
      category,
      awayValue,
      homeValue,
    });

    return [
      stat(
        'sog',
        result.awaySog,
        result.homeSog,
      ),
      stat(
        'faceoffWinningPctg',
        faceoffs,
        1 - faceoffs,
      ),
      stat(
        'powerPlay',
        `${awayGoals}/${Math.max(awayGoals, awayChances)}`,
        `${homeGoals}/${Math.max(homeGoals, homeChances)}`,
      ),
      ...(['pim', 'hits', 'blockedShots', 'giveaways', 'takeaways'] as const).map((key: 'hits' | 'blockedShots' | 'giveaways' | 'takeaways' | 'pim'): Record<string, unknown> => (stat(
        key,
        total(
          game.away,
          key,
        ),
        total(
          game.home,
          key,
        ),
      ))),
    ];
  }

  /**
   * Play-by-play: period markers, faceoffs, shots, goals and penalties.
   *
   * @param {FakeResult} result Game result.
   * @returns {Record<string, unknown>[]} Plays in order.
   */
  private static plays(result: FakeResult): Record<string, unknown>[] {
    const { game } = result;
    const random = new FakeRandom(
      'plays',
      game.id,
    );
    const teamId = (abbrev: string): number => (FakeLeague.team(abbrev)!.id);
    const goalie = (team: string): number => (result.dressed[team === game.away ? 'home' : 'away'][18]!);
    const periods = {
      REG: 3,
      OT: 4,
      SO: 5,
    }[result.endedIn];
    const plays: { period: number, time: string, type: string, details?: Record<string, unknown> }[] = [];

    for (let period = 1; period <= periods; period++) {
      plays.push(
        {
          period,
          time: '00:00',
          type: 'period-start',
        },
        {
          period,
          time: '00:00',
          type: 'faceoff',
        },
        {
          period,
          time: period === 4 ? '05:00' : '20:00',
          type: 'period-end',
        },
      );

      for (const side of ['away', 'home'] as const) {
        for (let shot = 0; shot < 3 && period <= 3; shot++) {
          plays.push({
            period,
            time: random.clock(),
            type: 'shot-on-goal',
            details: {
              eventOwnerTeamId: teamId(game[side]),
              shootingPlayerId: random.pick(result.dressed[side].slice(
                0,
                18,
              )),
              goalieInNetId: goalie(game[side]),
              shotType: random.pick(FakeWebApi.SHOT_TYPES),
            },
          });
        }
      }
    }

    for (const goal of result.goals) {
      plays.push({
        period: goal.period,
        time: goal.time,
        type: 'goal',
        details: {
          eventOwnerTeamId: teamId(goal.team),
          scoringPlayerId: goal.scorer,
          assist1PlayerId: goal.assists[0],
          assist2PlayerId: goal.assists[1],
          goalieInNetId: goalie(goal.team),
          shotType: goal.shotType,
          awayScore: goal.awayScore,
          homeScore: goal.homeScore,
        },
      });
    }

    for (const penalty of result.penalties) {
      plays.push({
        period: penalty.period,
        time: penalty.time,
        type: 'penalty',
        details: {
          eventOwnerTeamId: teamId(penalty.team),
          committedByPlayerId: penalty.player,
          drawnByPlayerId: penalty.drawnBy,
          servedByPlayerId: penalty.servedBy,
          typeCode: penalty.type,
          descKey: penalty.descKey,
          duration: penalty.duration,
        },
      });
    }

    plays.push({
      period: periods,
      time: '00:00',
      type: 'game-end',
    });

    return plays.sort((a: { period: number, time: string }, b: { period: number, time: string }): number => (a.period - b.period || a.time.localeCompare(b.time)))
      .map((play: { period: number, time: string, type: string, details?: Record<string, unknown> }, index: number): Record<string, unknown> => ({
        eventId: index + 1,
        periodDescriptor: {
          number: play.period,
          periodType: play.period <= 3 ? 'REG' : (play.period === 4 ? 'OT' : 'SO'),
        },
        timeInPeriod: play.time,
        typeDescKey: play.type,
        details: play.details,
      }));
  }

  /**
   * Standings before a date.
   *
   * @param {string} date Cutoff date.
   * @returns {Record<string, unknown>} The standings.
   */
  private static standings(date: string): Record<string, unknown> {
    const rows = FakeLeague.standings(date);
    const wildcard = new Map<string, number>();

    for (const conference of ['Eastern', 'Western']) {
      const inConference = rows.filter((row: FakeStanding): boolean => (row.team.conference === conference));
      const leaders = new Set(inConference.filter((row: FakeStanding): boolean => (inConference.filter((other: FakeStanding): boolean => (other.team.division === row.team.division))
        .indexOf(row) < 3)));

      inConference.filter((row: FakeStanding): boolean => (!leaders.has(row)))
        .forEach((row: FakeStanding, index: number): void => {
          wildcard.set(
            row.team.abbrev,
            index + 1,
          );
        });
    }

    const record = (results: string[]): [number, number, number] => ([
      results.filter((result: string): boolean => (result === 'W')).length,
      results.filter((result: string): boolean => (result === 'L')).length,
      results.filter((result: string): boolean => (result === 'OT')).length,
    ]);

    return {
      wildCardIndicator: true,
      standings: rows.map((row: FakeStanding, index: number): Record<string, unknown> => {
        const last = row.results.at(-1);
        const streak = last ? row.results.length - row.results.findLastIndex((result: string): boolean => (result !== last)) - 1 : 0;
        const [l10Wins, l10Losses, l10OtLosses] = record(row.results.slice(-10));
        const [homeWins, homeLosses, homeOtLosses] = record(row.home);
        const [roadWins, roadLosses, roadOtLosses] = record(row.road);

        return {
          seasonId: FakeLeague.SEASON,
          date,
          teamAbbrev: FakeWebApi.text(row.team.abbrev),
          teamName: FakeWebApi.text(row.team.name),
          teamCommonName: FakeWebApi.text(row.team.common),
          placeName: FakeWebApi.text(row.team.place),
          conferenceName: row.team.conference,
          conferenceAbbrev: row.team.conference[0],
          divisionName: row.team.division,
          divisionAbbrev: row.team.division[0],
          leagueSequence: index + 1,
          conferenceSequence: rows.filter((other: FakeStanding): boolean => (other.team.conference === row.team.conference)).indexOf(row) + 1,
          divisionSequence: rows.filter((other: FakeStanding): boolean => (other.team.division === row.team.division)).indexOf(row) + 1,
          wildcardSequence: wildcard.get(row.team.abbrev) ?? 0,
          gamesPlayed: row.gamesPlayed,
          wins: row.wins,
          losses: row.losses,
          otLosses: row.otLosses,
          points: row.points,
          pointPctg: row.gamesPlayed ? row.points / (row.gamesPlayed * 2) : 0,
          regulationWins: row.regulationWins,
          regulationPlusOtWins: row.regulationPlusOtWins,
          goalFor: row.goalFor,
          goalAgainst: row.goalAgainst,
          goalDifferential: row.goalFor - row.goalAgainst,
          streakCode: last,
          streakCount: streak,
          l10Wins,
          l10Losses,
          l10OtLosses,
          homeWins,
          homeLosses,
          homeOtLosses,
          roadWins,
          roadLosses,
          roadOtLosses,
        };
      }),
    };
  }

  /**
   * A team's current roster. Only the current season is available.
   *
   * @param {string} abbrev Team abbreviation.
   * @param {string} season "current" or a season ID.
   * @returns {FakeResponse} The roster.
   */
  private static roster(
    abbrev: string,
    season: string,
  ): FakeResponse {
    if (!FakeLeague.team(abbrev) || (season !== 'current' && Number(season) !== FakeLeague.SEASON)) {
      return FakeWebApi.notFound();
    }

    const players = FakeLeague.roster(abbrev);
    const entry = (player: FakePlayer): Record<string, unknown> => ({
      id: player.id,
      ...FakeWebApi.names(player.id),
      sweaterNumber: player.number,
      positionCode: player.position,
      shootsCatches: player.shoots,
      heightInInches: player.height,
      weightInPounds: player.weight,
      birthDate: player.birthDate,
      birthCity: FakeWebApi.text(player.birthCity),
      birthCountry: player.country,
    });

    return FakeWebApi.ok({
      forwards: players.filter((player: FakePlayer): boolean => (['C', 'L', 'R'].includes(player.position))).map(entry),
      defensemen: players.filter((player: FakePlayer): boolean => (player.position === 'D')).map(entry),
      goalies: players.filter((player: FakePlayer): boolean => (player.position === 'G')).map(entry),
    });
  }

  /**
   * A team's games this season, optionally for one month.
   *
   * @param {string} abbrev Team abbreviation.
   * @param {string} season "now" or a season ID.
   * @param {string | undefined} month YYYY-MM, or undefined for the whole season.
   * @returns {FakeResponse} The schedule.
   */
  private static clubSchedule(
    abbrev: string,
    season: string,
    month: string | undefined,
  ): FakeResponse {
    if (!FakeLeague.team(abbrev) || (season !== 'now' && Number(season) !== FakeLeague.SEASON)) {
      return FakeWebApi.notFound();
    }

    return FakeWebApi.ok({
      clubTimezone: 'America/New_York',
      games: FakeLeague.games().filter((game: FakeGame): boolean => ((game.away === abbrev || game.home === abbrev) && (!month || game.date.startsWith(month))))
        .map((game: FakeGame): Record<string, unknown> => (FakeWebApi.summary(game))),
    });
  }

  /**
   * A team's player stats for a season.
   *
   * @param {string} abbrev Team abbreviation.
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @returns {FakeResponse} The stats.
   */
  private static clubStats(
    abbrev: string,
    season: number,
    gameType: number,
  ): FakeResponse {
    if (!FakeLeague.team(abbrev)) {
      return FakeWebApi.notFound();
    }

    const players = FakeLeague.roster(abbrev).map((player: FakePlayer): [FakePlayer, FakeTotals] => ([
      player,
      FakeStats.totals(
        player,
        season,
        gameType,
      ),
    ]))
      .filter(([, totals]: [FakePlayer, FakeTotals]): boolean => (totals.gamesPlayed > 0));

    return FakeWebApi.ok({
      season: String(season),
      gameType,
      skaters: players.filter(([player]: [FakePlayer, FakeTotals]): boolean => (player.position !== 'G'))
        .map(([player, totals]: [FakePlayer, FakeTotals]): Record<string, unknown> => ({
          playerId: player.id,
          ...FakeWebApi.names(player.id),
          positionCode: player.position,
          gamesPlayed: totals.gamesPlayed,
          goals: totals.goals,
          assists: totals.assists,
          points: totals.points,
          plusMinus: totals.plusMinus,
          penaltyMinutes: totals.pim,
          powerPlayGoals: totals.powerPlayGoals,
          shorthandedGoals: totals.shorthandedGoals,
          gameWinningGoals: totals.gameWinningGoals,
          overtimeGoals: totals.otGoals,
          shots: totals.shots,
          shootingPctg: totals.shootingPctg,
          avgTimeOnIcePerGame: totals.avgToi,
          faceoffWinPctg: totals.faceoffWinningPctg,
        })),
      goalies: players.filter(([player]: [FakePlayer, FakeTotals]): boolean => (player.position === 'G'))
        .map(([player, totals]: [FakePlayer, FakeTotals]): Record<string, unknown> => ({
          playerId: player.id,
          ...FakeWebApi.names(player.id),
          gamesPlayed: totals.gamesPlayed,
          gamesStarted: totals.gamesStarted,
          wins: totals.wins,
          losses: totals.losses,
          overtimeLosses: totals.otLosses,
          goalsAgainstAverage: totals.goalsAgainstAvg,
          savePercentage: totals.savePctg,
          shutouts: totals.shutouts,
          shotsAgainst: totals.shotsAgainst,
          saves: totals.saves,
        })),
    });
  }

  /**
   * Totals in the player landing format.
   *
   * @param {FakeTotals} totals Totals.
   * @param {boolean} goalie Whether the player is a goalie.
   * @returns {Record<string, unknown>} The totals.
   */
  private static landingTotals(
    totals: FakeTotals,
    goalie: boolean,
  ): Record<string, unknown> {
    if (goalie) {
      return {
        gamesPlayed: totals.gamesPlayed,
        gamesStarted: totals.gamesStarted,
        wins: totals.wins,
        losses: totals.losses,
        otLosses: totals.otLosses,
        shotsAgainst: totals.shotsAgainst,
        goalsAgainst: totals.goalsAgainst,
        goalsAgainstAvg: totals.goalsAgainstAvg,
        savePctg: totals.savePctg,
        shutouts: totals.shutouts,
        goals: 0,
        assists: 0,
        pim: totals.pim,
      };
    }

    return {
      gamesPlayed: totals.gamesPlayed,
      goals: totals.goals,
      assists: totals.assists,
      points: totals.points,
      plusMinus: totals.plusMinus,
      pim: totals.pim,
      powerPlayGoals: totals.powerPlayGoals,
      powerPlayPoints: totals.powerPlayPoints,
      shorthandedGoals: totals.shorthandedGoals,
      shorthandedPoints: totals.shorthandedGoals,
      gameWinningGoals: totals.gameWinningGoals,
      otGoals: totals.otGoals,
      shots: totals.shots,
      shootingPctg: totals.shootingPctg,
      avgToi: FakeWebApi.toi(totals.avgToi),
      faceoffWinningPctg: totals.faceoffWinningPctg,
    };
  }

  /**
   * Adds totals together.
   *
   * @param {FakeTotals[]} all Totals to add.
   * @returns {FakeTotals} The sum, with rates recomputed.
   */
  private static combine(all: FakeTotals[]): FakeTotals {
    const sum = (key: keyof FakeTotals): number => (all.reduce((total: number, totals: FakeTotals): number => (total + (totals[key] ?? 0)), 0));
    const games = sum('gamesPlayed');
    const shots = sum('shots');
    const shotsAgainst = sum('shotsAgainst');
    const goalsAgainst = sum('goalsAgainst');
    const faceoffs = all.filter((totals: FakeTotals): boolean => (totals.faceoffWinningPctg !== undefined));

    return {
      gamesPlayed: games,
      goals: sum('goals'),
      assists: sum('assists'),
      points: sum('points'),
      plusMinus: sum('plusMinus'),
      pim: sum('pim'),
      powerPlayGoals: sum('powerPlayGoals'),
      powerPlayPoints: sum('powerPlayPoints'),
      shorthandedGoals: sum('shorthandedGoals'),
      gameWinningGoals: sum('gameWinningGoals'),
      otGoals: sum('otGoals'),
      shots,
      shootingPctg: shots ? sum('goals') / shots : 0,
      avgToi: games ? Math.round(all.reduce((total: number, totals: FakeTotals): number => (total + (totals.avgToi * totals.gamesPlayed)), 0) / games) : 0,
      faceoffWinningPctg: faceoffs.length ? faceoffs.reduce((total: number, totals: FakeTotals): number => (total + totals.faceoffWinningPctg!), 0) / faceoffs.length : undefined,
      hits: sum('hits'),
      blockedShots: sum('blockedShots'),
      giveaways: sum('giveaways'),
      takeaways: sum('takeaways'),
      gamesStarted: sum('gamesStarted'),
      wins: sum('wins'),
      losses: sum('losses'),
      otLosses: sum('otLosses'),
      shotsAgainst,
      goalsAgainst,
      saves: shotsAgainst - goalsAgainst,
      savePctg: shotsAgainst ? (shotsAgainst - goalsAgainst) / shotsAgainst : 0,
      goalsAgainstAvg: games ? goalsAgainst / sum('gamesStarted') : 0,
      shutouts: sum('shutouts'),
    };
  }

  /**
   * A game log entry in the NHL format.
   *
   * @param {FakeLogEntry} entry Entry.
   * @returns {Record<string, unknown>} The entry.
   */
  private static logEntry(entry: FakeLogEntry): Record<string, unknown> {
    const { line } = entry;
    const goalie = line.shotsAgainst !== undefined;

    return {
      gameId: entry.gameId,
      gameDate: entry.gameDate,
      gameTypeId: entry.gameTypeId,
      teamAbbrev: entry.teamAbbrev,
      opponentAbbrev: entry.opponentAbbrev,
      homeRoadFlag: entry.homeRoadFlag,
      goals: line.goals,
      assists: line.assists,
      points: goalie ? undefined : line.goals + line.assists,
      plusMinus: goalie ? undefined : line.plusMinus,
      pim: line.pim,
      shots: goalie ? undefined : line.shots,
      toi: FakeWebApi.toi(line.toi),
      powerPlayGoals: goalie ? undefined : line.powerPlayGoals,
      powerPlayPoints: goalie ? undefined : line.powerPlayPoints,
      gameWinningGoals: goalie ? undefined : line.gameWinningGoals,
      otGoals: goalie ? undefined : line.otGoals,
      shifts: goalie ? undefined : line.shifts,
      gamesStarted: goalie ? (line.starter ? 1 : 0) : undefined,
      decision: line.decision,
      shotsAgainst: line.shotsAgainst,
      goalsAgainst: line.goalsAgainst,
      savePctg: goalie && line.shotsAgainst ? (line.shotsAgainst - line.goalsAgainst!) / line.shotsAgainst : undefined,
    };
  }

  /**
   * A player's landing page.
   *
   * @param {number} id Player ID.
   * @returns {FakeResponse} The page.
   */
  private static playerLanding(id: number): FakeResponse {
    const player = FakeLeague.player(id);
    if (!player) {
      return FakeWebApi.notFound();
    }

    const goalie = player.position === 'G';
    const random = new FakeRandom(
      'landing',
      id,
    );
    const seasons = FakeStats.seasons(player);
    const nhl = seasons.flatMap((season: number): [number, number, FakeTotals][] => ([2, 3].map((gameType: number): [number, number, FakeTotals] => ([
      season,
      gameType,
      FakeStats.totals(
        player,
        season,
        gameType,
      ),
    ]))))
      .filter(([, , totals]: [number, number, FakeTotals]): boolean => (totals.gamesPlayed > 0));
    const career = (gameType: number): FakeTotals => (FakeWebApi.combine(nhl.filter(([, type]: [number, number, FakeTotals]): boolean => (type === gameType))
      .map(([, , totals]: [number, number, FakeTotals]): FakeTotals => (totals))));
    const junior = random.pick(FakeWebApi.LEAGUES);
    const firstStart = Math.floor(seasons[0]! / 10000);
    const team = player.team ? FakeLeague.team(player.team) : undefined;
    const recent = FakeStats.log(
      player,
      FakeLeague.SEASON,
      2,
    ).slice(-5)
      .reverse();

    return FakeWebApi.ok({
      playerId: id,
      isActive: player.active,
      currentTeamAbbrev: player.team,
      fullTeamName: team ? FakeWebApi.text(team.name) : undefined,
      ...FakeWebApi.names(id),
      sweaterNumber: player.number,
      position: player.position,
      heightInInches: player.height,
      weightInPounds: player.weight,
      birthDate: player.birthDate,
      birthCity: FakeWebApi.text(player.birthCity),
      birthCountry: player.country,
      shootsCatches: player.shoots,
      draftDetails: player.draft ? {
        year: player.draft.year,
        teamAbbrev: player.draft.team,
        round: player.draft.round,
        pickInRound: player.draft.pick,
        overallPick: player.draft.overall,
      } : undefined,
      featuredStats: player.active ? {
        season: FakeLeague.SEASON,
        regularSeason: {
          subSeason: FakeWebApi.landingTotals(
            FakeStats.totals(
              player,
              FakeLeague.SEASON,
              2,
            ),
            goalie,
          ),
          career: FakeWebApi.landingTotals(
            career(2),
            goalie,
          ),
        },
      } : undefined,
      careerTotals: {
        regularSeason: FakeWebApi.landingTotals(
          career(2),
          goalie,
        ),
        playoffs: FakeWebApi.landingTotals(
          career(3),
          goalie,
        ),
      },
      last5Games: recent.map((entry: FakeLogEntry): Record<string, unknown> => (FakeWebApi.logEntry(entry))),
      seasonTotals: [
        ...[firstStart - 2, firstStart - 1].map((start: number, index: number): Record<string, unknown> => ({
          season: (start * 10000) + start + 1,
          gameTypeId: 2,
          leagueAbbrev: junior,
          teamName: FakeWebApi.text(`${random.pick(['Northfield', 'Riverton', 'Lakeside'])} ${random.pick(['Hawks', 'Storm', 'Raiders'])}`),
          sequence: index + 1,
          gamesPlayed: random.int(
            40,
            68,
          ),
          goals: goalie ? 0 : random.int(
            5,
            40,
          ),
          assists: goalie ? 0 : random.int(
            5,
            50,
          ),
        })),
        ...nhl.map(([season, gameType, totals]: [number, number, FakeTotals]): Record<string, unknown> => ({
          season,
          gameTypeId: gameType,
          leagueAbbrev: 'NHL',
          teamName: FakeWebApi.text(FakeLeague.team(player.team ?? player.retired!.team)?.name ?? player.retired!.team),
          sequence: 1,
          ...FakeWebApi.landingTotals(
            totals,
            goalie,
          ),
        })),
      ],
    });
  }

  /**
   * A player's game log.
   *
   * @param {number} id Player ID.
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @returns {FakeResponse} The log, newest first.
   */
  private static gameLog(
    id: number,
    season: number,
    gameType: number,
  ): FakeResponse {
    const player = FakeLeague.player(id);
    if (!player) {
      return FakeWebApi.notFound();
    }

    const log = FakeStats.log(
      player,
      season,
      gameType,
    );

    return FakeWebApi.ok({
      seasonId: season,
      gameTypeId: gameType,
      playerStatsSeasons: FakeStats.seasons(player).map((played: number): Record<string, unknown> => ({
        season: played,
        gameTypes: [2],
      })),
      gameLog: [...log].reverse()
        .map((entry: FakeLogEntry): Record<string, unknown> => (FakeWebApi.logEntry(entry))),
    });
  }

  /**
   * A bracket: every series for a finished postseason, or projected first-round matchups for the current one.
   *
   * @param {number} year Year the playoffs end.
   * @returns {FakeSeries[]} The series.
   */
  private static bracketSeries(year: number): FakeSeries[] {
    const random = new FakeRandom(
      'bracket',
      year,
    );
    const current = year === FakeLeague.SEASON % 10000;
    const seeds = (conference: string): FakeTeam[] => (current
      ? FakeLeague.standings(FakeLeague.TODAY).filter((row: FakeStanding): boolean => (row.team.conference === conference))
        .slice(
          0,
          8,
        )
        .map((row: FakeStanding): FakeTeam => (row.team))
      : random.shuffle(FakeLeague.teams().filter((team: FakeTeam): boolean => (team.conference === conference))).slice(
        0,
        8,
      ));
    const series: FakeSeries[] = [];
    const letters = 'ABCDEFGHIJKLMNO';
    const play = (round: number, top: FakeTeam, bottom: FakeTeam): FakeTeam => {
      const losses = current ? 0 : random.int(
        0,
        3,
      );
      const topWon = random.chance(0.6);

      series.push({
        letter: letters[series.length]!,
        round,
        top,
        bottom,
        topWins: current ? 0 : (topWon ? 4 : losses),
        bottomWins: current ? 0 : (topWon ? losses : 4),
      });

      return topWon ? top : bottom;
    };
    let winners = ['Eastern', 'Western'].flatMap((conference: string): FakeTeam[] => {
      const teams = seeds(conference);

      return [[0, 7], [3, 4], [1, 6], [2, 5]].map(([top, bottom]: number[]): FakeTeam => (play(
        1,
        teams[top!]!,
        teams[bottom!]!,
      )));
    });

    if (current) {
      return series;
    }

    for (let round = 2; round <= 4; round++) {
      const next: FakeTeam[] = [];

      for (let index = 0; index < winners.length; index += 2) {
        next.push(play(
          round,
          winners[index]!,
          winners[index + 1]!,
        ));
      }

      winners = next;
    }

    return series;
  }

  /**
   * A team in a bracket series.
   *
   * @param {FakeTeam} team The team.
   * @returns {Record<string, unknown>} The team.
   */
  private static seriesTeam(team: FakeTeam): Record<string, unknown> {
    return {
      id: team.id,
      abbrev: team.abbrev,
      name: FakeWebApi.text(team.name),
      commonName: FakeWebApi.text(team.common),
    };
  }

  /**
   * The playoff bracket for the year the playoffs end.
   *
   * @param {number} year Year.
   * @returns {FakeResponse} The bracket.
   */
  private static playoffBracket(year: number): FakeResponse {
    const current = year === FakeLeague.SEASON % 10000;
    if (year > FakeLeague.SEASON % 10000) {
      return FakeWebApi.notFound();
    }

    return FakeWebApi.ok({
      bracketTitle: current ? undefined : FakeWebApi.text(`${year} Stanley Cup Playoffs`),
      series: FakeWebApi.bracketSeries(year).map((series: FakeSeries): Record<string, unknown> => ({
        seriesTitle: ['1st Round', '2nd Round', 'Conference Final', 'Stanley Cup Final'][series.round - 1],
        seriesAbbrev: ['R1', 'R2', 'ECF', 'SCF'][series.round - 1],
        seriesLetter: series.letter,
        playoffRound: series.round,
        topSeedRankAbbrev: 'D1',
        topSeedWins: series.topWins,
        bottomSeedRankAbbrev: 'WC1',
        bottomSeedWins: series.bottomWins,
        winningTeamId: series.topWins === 4 ? series.top.id : (series.bottomWins === 4 ? series.bottom.id : undefined),
        topSeedTeam: FakeWebApi.seriesTeam(series.top),
        bottomSeedTeam: FakeWebApi.seriesTeam(series.bottom),
      })),
    });
  }

  /**
   * One series' games.
   *
   * @param {number} season Season ID.
   * @param {string} letter Series letter.
   * @returns {FakeResponse} The series.
   */
  private static playoffSeries(
    season: number,
    letter: string,
  ): FakeResponse {
    const series = FakeWebApi.bracketSeries(season % 10000).find((candidate: FakeSeries): boolean => (candidate.letter === letter.toUpperCase()));
    if (!series) {
      return FakeWebApi.notFound();
    }

    const random = new FakeRandom(
      'series',
      season,
      letter,
    );
    const start = Math.floor(season / 10000);
    const games = series.topWins + series.bottomWins;
    const winner = series.topWins === 4 ? series.top : series.bottom;
    const loserWins = Math.min(
      series.topWins,
      series.bottomWins,
    );
    const lossGames = new Set(random.shuffle(Array.from(
      {
        length: games - 1,
      },
      (_: unknown, index: number): number => (index),
    )).slice(
      0,
      loserWins,
    ));
    const team = (abbrev: FakeTeam, score: number, wins: number): Record<string, unknown> => ({
      ...FakeWebApi.seriesTeam(abbrev),
      score,
      seriesWins: wins,
    });

    return FakeWebApi.ok({
      roundLabel: ['1st-round', '2nd-round', 'conference-finals', 'stanley-cup-final'][series.round - 1],
      seriesLetter: series.letter,
      neededToWin: 4,
      topSeedTeam: {
        ...FakeWebApi.seriesTeam(series.top),
        seriesWins: series.topWins,
      },
      bottomSeedTeam: {
        ...FakeWebApi.seriesTeam(series.bottom),
        seriesWins: series.bottomWins,
      },
      games: Array.from(
        {
          length: games,
        },
        (_: unknown, index: number): Record<string, unknown> => {
          const topHome = [0, 1, 4, 6].includes(index);
          const topWon = (winner === series.top) !== lossGames.has(index);
          const high = random.int(
            2,
            6,
          );
          const low = random.int(
            0,
            high - 1,
          );
          const date = FakeLeague.addDays(
            `${start + 1}-04-${String(18 + (series.round * 2)).padStart(
              2,
              '0',
            )}`,
            (series.round - 1) * 14 + (index * 2),
          );

          return {
            id: (start * 1_000_000) + 30_000 + (series.round * 100) + ('ABCDEFGHIJKLMNO'.indexOf(series.letter) * 10) + index + 1,
            season,
            gameType: 3,
            gameNumber: index + 1,
            gameDate: date,
            startTimeUTC: `${FakeLeague.addDays(
              date,
              1,
            )}T00:00:00Z`,
            gameState: 'OFF',
            awayTeam: team(
              topHome ? series.bottom : series.top,
              topHome === topWon ? low : high,
              0,
            ),
            homeTeam: team(
              topHome ? series.top : series.bottom,
              topHome === topWon ? high : low,
              0,
            ),
            periodDescriptor: {
              number: 3,
              periodType: 'REG',
            },
            gameOutcome: {
              lastPeriodType: 'REG',
            },
          };
        },
      ),
    });
  }

  /**
   * A fake prospect name.
   *
   * @param {FakeRandom} random Random stream.
   * @returns {[string, string]} First and last name.
   */
  private static prospect(random: FakeRandom): [string, string] {
    return [
      random.pick(['Adrian', 'Blake', 'Cody', 'Declan', 'Emil', 'Fraser', 'Gage', 'Hayden', 'Jasper', 'Kai', 'Lennox', 'Milo']),
      random.pick(['Arbour', 'Birchall', 'Calloway', 'Dempsey', 'Eastman', 'Forsyth', 'Gillam', 'Harrow', 'Iverson', 'Jardine', 'Keswick', 'Larrabee']),
    ];
  }

  /**
   * Draft prospect rankings.
   *
   * @param {number} year Draft year.
   * @returns {Record<string, unknown>} The rankings.
   */
  private static draftRankings(year: number): Record<string, unknown> {
    const random = new FakeRandom(
      'rankings',
      year,
    );

    return {
      draftYear: year,
      categoryId: 1,
      categoryKey: 'north-american-skater',
      rankings: Array.from(
        {
          length: 32,
        },
        (_: unknown, index: number): Record<string, unknown> => {
          const [firstName, lastName] = FakeWebApi.prospect(random);

          return {
            firstName,
            lastName,
            positionCode: random.pick(['C', 'L', 'R', 'D']),
            shootsCatches: random.chance(0.6) ? 'L' : 'R',
            heightInInches: random.int(
              69,
              77,
            ),
            weightInPounds: random.int(
              165,
              215,
            ),
            lastAmateurClub: `${random.pick(['Northfield', 'Riverton', 'Lakeside'])} ${random.pick(['Hawks', 'Storm', 'Raiders'])}`,
            lastAmateurLeague: random.pick(FakeWebApi.LEAGUES),
            birthDate: `${year - 18}-0${random.int(
              1,
              9,
            )}-1${random.int(
              0,
              9,
            )}`,
            birthCountry: random.pick(['CAN', 'USA', 'SWE', 'FIN']),
            midtermRank: index + 1,
            finalRank: index + 1,
          };
        },
      ),
    };
  }

  /**
   * Draft picks for a year, all rounds or one.
   *
   * @param {number} year Draft year.
   * @param {string} round "all" or a round number.
   * @returns {FakeResponse} The picks.
   */
  private static draftPicks(
    year: number,
    round: string,
  ): FakeResponse {
    const rounds = year >= 2005 ? 7 : 12;
    if (year > 2026 || (round !== 'all' && Number(round) > rounds)) {
      return FakeWebApi.notFound();
    }

    const random = new FakeRandom(
      'draft',
      year,
    );
    const order = random.shuffle(FakeLeague.teams().map((team: FakeTeam): string => (team.abbrev)));
    const picks = Array.from(
      {
        length: rounds * order.length,
      },
      (_: unknown, index: number): Record<string, unknown> => {
        const pickRound = Math.floor(index / order.length) + 1;
        const original = order[index % order.length]!;
        const owner = random.chance(0.15) ? random.pick(order) : original;
        const [firstName, lastName] = FakeWebApi.prospect(random);

        return {
          round: pickRound,
          pickInRound: (index % order.length) + 1,
          overallPick: index + 1,
          teamId: FakeLeague.team(owner)!.id,
          teamAbbrev: owner,
          teamPickHistory: owner === original ? owner : `${original}-${owner}`,
          firstName: FakeWebApi.text(firstName),
          lastName: FakeWebApi.text(lastName),
          positionCode: random.pick(['C', 'L', 'R', 'D', 'G']),
          countryCode: random.pick(['CAN', 'USA', 'SWE', 'FIN', 'CZE']),
          heightInInches: random.int(
            69,
            77,
          ),
          weightInPounds: random.int(
            165,
            215,
          ),
          amateurLeague: random.pick(FakeWebApi.LEAGUES),
          amateurClubName: `${random.pick(['Northfield', 'Riverton', 'Lakeside'])} ${random.pick(['Hawks', 'Storm', 'Raiders'])}`,
        };
      },
    );

    return FakeWebApi.ok({
      draftYear: year,
      state: 'over',
      picks: round === 'all' ? picks : picks.filter((pick: Record<string, unknown>): boolean => (pick.round === Number(round))),
    });
  }

  /**
   * Player search: every word of the query must start a word of the name. Retired players come first, as they often do in the real search.
   *
   * @param {URLSearchParams} params Query parameters.
   * @returns {Record<string, unknown>[]} Matching players.
   */
  private static search(params: URLSearchParams): Record<string, unknown>[] {
    const normalize = (text: string): string[] => (text.normalize('NFD').replace(
      /[̀-ͯ]/g,
      '',
    )
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean));
    const query = normalize(params.get('q') ?? '');
    const activeOnly = params.get('active') === 'true';

    return FakeLeague.players().filter((player: FakePlayer): boolean => {
      const words = normalize(`${player.first} ${player.last}`);

      return (!activeOnly || player.active) && query.length > 0 && query.every((part: string): boolean => (words.some((word: string): boolean => (word.startsWith(part)))));
    })
      .slice(
        0,
        Number(params.get('limit') ?? 20),
      )
      .map((player: FakePlayer): Record<string, unknown> => ({
        playerId: String(player.id),
        name: `${player.first} ${player.last}`,
        positionCode: player.position,
        teamAbbrev: player.team ?? null,
        lastTeamAbbrev: player.team ?? player.retired?.team ?? null,
        lastSeasonId: String(player.retired?.season ?? FakeLeague.SEASON),
        sweaterNumber: player.number,
        active: player.active,
        birthCountry: player.country,
      }));
  }
}
