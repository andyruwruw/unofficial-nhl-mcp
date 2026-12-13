// Local Imports
import { FakeRandom } from './fake-random';
import { FakeLeague } from './fake-league';
import { FakeStats } from './fake-stats';
import { FakeWebApi } from './fake-web-api';
import { FakeShifts } from './fake-shifts';

// Types
import type {
  FakeStanding,
  FakePlayer,
  FakeTeam,
} from './fake-league';
import type { FakeResponse } from './fake-web-api';

/**
 * A stats row.
 */
type Row = Record<string, unknown>;

/**
 * A row filter parsed from a cayenne expression.
 */
type Condition = (row: Row) => boolean;

/**
 * Serves `api.nhle.com/stats/rest` from the fake league, evaluating the cayenne filters, sort, start and limit the way the real API does.
 */
export class FakeStatsApi {
  /**
   * Comparison operators, longest first so `>=` wins over `>`.
   */
  private static readonly OPERATORS = ['>=', '<=', '!=', '=', '>', '<'];

  /**
   * Answers a request.
   *
   * @param {URL} url Request URL.
   * @returns {FakeResponse | undefined} The response, or undefined if no route matches.
   */
  static respond(url: URL): FakeResponse | undefined {
    const path = url.pathname.replace(
      /^\/stats\/rest\/en\//,
      '',
    );

    if (path === 'team') {
      return FakeWebApi.ok(FakeStatsApi.teamList());
    }

    if (path === 'shiftcharts') {
      const gameId = FakeStatsApi.number(
        url.searchParams.get('cayenneExp') ?? '',
        'gameId',
      );

      return FakeWebApi.ok({
        data: gameId ? FakeShifts.chart(gameId) : [],
      });
    }

    const match = /^(skater|goalie|team)\/[A-Za-z]+$/.exec(path);
    if (!match) {
      return undefined;
    }

    const params = url.searchParams;
    const season = FakeStatsApi.number(
      params.get('cayenneExp') ?? '',
      'seasonId',
    ) ?? FakeLeague.SEASON;
    const gameType = FakeStatsApi.number(
      params.get('cayenneExp') ?? '',
      'gameTypeId',
    ) ?? 2;

    return FakeWebApi.ok(FakeStatsApi.select(
      FakeStatsApi.rows(
        match[1]!,
        season,
        gameType,
      ),
      params,
    ));
  }

  /**
   * Applies cayenne filters, sort, start and limit to rows, as the stats and records APIs do.
   *
   * @param {Row[]} all Every row.
   * @param {URLSearchParams} params Query parameters.
   * @returns {{ data: Row[], total: number }} The page and the matching count.
   */
  static select(
    all: Row[],
    params: URLSearchParams,
  ): { data: Row[], total: number } {
    const conditions = [
      ...FakeStatsApi.parse(params.get('cayenneExp') ?? ''),
      ...FakeStatsApi.parse(params.get('factCayenneExp') ?? ''),
    ];
    const rows = all.filter((row: Row): boolean => (conditions.every((condition: Condition): boolean => (condition(row)))));
    const sort = JSON.parse(params.get('sort') ?? '[]') as { property: string, direction: 'ASC' | 'DESC' }[];

    rows.sort((a: Row, b: Row): number => {
      for (const { property, direction } of sort) {
        const order = FakeStatsApi.compare(
          a[property],
          b[property],
        );

        if (order) {
          return direction === 'ASC' ? order : -order;
        }
      }

      return 0;
    });

    const start = Number(params.get('start') ?? 0);

    return {
      data: rows.slice(
        start,
        start + Number(params.get('limit') ?? 50),
      ),
      total: rows.length,
    };
  }

  /**
   * Every franchise name, current and former.
   *
   * @returns {Record<string, unknown>} The list.
   */
  private static teamList(): Record<string, unknown> {
    const data = [
      ...FakeLeague.teams().map((team: FakeTeam): Row => ({
        id: team.id,
        franchiseId: team.id,
        fullName: team.name,
        triCode: team.abbrev,
      })),
      ...FakeLeague.FORMER_TEAMS.map(([triCode, fullName]: readonly [string, string], index: number): Row => ({
        id: 100 + index,
        franchiseId: null,
        fullName,
        triCode,
      })),
    ];

    return {
      data,
      total: data.length,
    };
  }

  /**
   * Rows for one entity, season and game type.
   *
   * @param {string} entity skater, goalie or team.
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @returns {Row[]} The rows.
   */
  private static rows(
    entity: string,
    season: number,
    gameType: number,
  ): Row[] {
    if (entity === 'team') {
      return FakeStatsApi.teamRows(
        season,
        gameType,
      );
    }

    return FakeLeague.players().filter((player: FakePlayer): boolean => (player.active && (entity === 'goalie') === (player.position === 'G')))
      .flatMap((player: FakePlayer): Row[] => {
        const totals = FakeStats.totals(
          player,
          season,
          gameType,
        );
        if (!totals.gamesPlayed) {
          return [];
        }

        const common = {
          playerId: player.id,
          lastName: player.last,
          teamAbbrevs: player.team,
          nationalityCode: player.country,
          seasonId: season,
          gameTypeId: gameType,
          gamesPlayed: totals.gamesPlayed,
        };

        if (entity === 'goalie') {
          return [
            {
              ...common,
              goalieFullName: `${player.first} ${player.last}`,
              gamesStarted: totals.gamesStarted,
              wins: totals.wins,
              losses: totals.losses,
              otLosses: totals.otLosses,
              savePct: totals.savePctg,
              goalsAgainstAverage: totals.goalsAgainstAvg,
              shutouts: totals.shutouts,
              saves: totals.saves,
              shotsAgainst: totals.shotsAgainst,
              goalsAgainst: totals.goalsAgainst,
            },
          ];
        }

        return [
          {
            ...common,
            skaterFullName: `${player.first} ${player.last}`,
            positionCode: player.position,
            goals: totals.goals,
            assists: totals.assists,
            points: totals.points,
            plusMinus: totals.plusMinus,
            penaltyMinutes: totals.pim,
            ppGoals: totals.powerPlayGoals,
            ppPoints: totals.powerPlayPoints,
            shGoals: totals.shorthandedGoals,
            gameWinningGoals: totals.gameWinningGoals,
            otGoals: totals.otGoals,
            evGoals: totals.goals - totals.powerPlayGoals - totals.shorthandedGoals,
            shots: totals.shots,
            shootingPct: totals.shootingPctg,
            pointsPerGame: totals.points / totals.gamesPlayed,
            faceoffWinPct: totals.faceoffWinningPctg ?? null,
            timeOnIcePerGame: totals.avgToi,
            ppTimeOnIcePerGame: Math.round(totals.avgToi * 0.12),
            shTimeOnIcePerGame: Math.round(totals.avgToi * 0.08),
            hits: totals.hits,
            blockedShots: totals.blockedShots,
            takeaways: totals.takeaways,
            giveaways: totals.giveaways,
          },
        ];
      });
  }

  /**
   * Team rows: standings for the current regular season, invented numbers otherwise.
   *
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @returns {Row[]} The rows.
   */
  private static teamRows(
    season: number,
    gameType: number,
  ): Row[] {
    if (gameType !== 2) {
      return [];
    }

    const standings = new Map(FakeLeague.standings(FakeLeague.TODAY).map((row: FakeStanding): [string, FakeStanding] => ([
      row.team.abbrev,
      row,
    ])));

    return FakeLeague.teams().map((team: FakeTeam): Row => {
      const random = new FakeRandom(
        'team-stats',
        season,
        team.abbrev,
      );
      const current = season === FakeLeague.SEASON ? standings.get(team.abbrev)! : undefined;
      const gamesPlayed = current?.gamesPlayed ?? 82;
      const wins = current?.wins ?? random.int(
        25,
        55,
      );
      const otLosses = current?.otLosses ?? random.int(
        4,
        12,
      );
      const losses = gamesPlayed - wins - otLosses;
      const goalsFor = current?.goalFor ?? random.int(
        200,
        300,
      );
      const goalsAgainst = current?.goalAgainst ?? random.int(
        200,
        300,
      );

      return {
        teamId: team.id,
        teamFullName: team.name,
        seasonId: season,
        gameTypeId: gameType,
        gamesPlayed,
        wins,
        losses,
        otLosses,
        points: (wins * 2) + otLosses,
        pointPct: ((wins * 2) + otLosses) / (gamesPlayed * 2),
        goalsFor,
        goalsAgainst,
        goalsForPerGame: goalsFor / gamesPlayed,
        goalsAgainstPerGame: goalsAgainst / gamesPlayed,
        powerPlayPct: random.int(
          14,
          30,
        ) / 100,
        penaltyKillPct: random.int(
          72,
          86,
        ) / 100,
        shotsForPerGame: random.int(
          260,
          340,
        ) / 10,
        shotsAgainstPerGame: random.int(
          260,
          340,
        ) / 10,
        faceoffWinPct: random.int(
          45,
          55,
        ) / 100,
      };
    });
  }

  /**
   * Reads a numeric equality from a cayenne expression.
   *
   * @param {string} expression Expression.
   * @param {string} property Property name.
   * @returns {number | undefined} The value, if present.
   */
  private static number(
    expression: string,
    property: string,
  ): number | undefined {
    const match = new RegExp(`(?:^| and )${property}=(\\d+)`).exec(expression);

    return match ? Number(match[1]) : undefined;
  }

  /**
   * Parses the subset of cayenne that `CayenneQueryBuilder` writes.
   *
   * @param {string} expression Expression.
   * @returns {Condition[]} One filter per clause.
   */
  private static parse(expression: string): Condition[] {
    return expression.split(' and ').filter(Boolean)
      .map((clause: string): Condition => {
        const inMatch = /^(\w+) in \((.*)\)$/.exec(clause);
        if (inMatch) {
          const values = inMatch[2]!.split(',').map((value: string): unknown => (FakeStatsApi.value(value)));

          return (row: Row): boolean => (values.includes(row[inMatch[1]!]));
        }

        const likeMatch = /^(\w+) likeIgnoreCase "(.*)"$/.exec(clause);
        if (likeMatch) {
          const pattern = new RegExp(
            `^${likeMatch[2]!.split('%').map((part: string): string => (part.replace(
              /[.*+?^${}()|[\]\\]/g,
              '\\$&',
            )))
              .join('.*')}$`,
            'i',
          );

          return (row: Row): boolean => (pattern.test(String(row[likeMatch[1]!] ?? '')));
        }

        for (const operator of FakeStatsApi.OPERATORS) {
          const index = clause.indexOf(operator);
          if (index > 0) {
            const property = clause.slice(
              0,
              index,
            );
            const expected = FakeStatsApi.value(clause.slice(index + operator.length));

            return (row: Row): boolean => {
              const order = FakeStatsApi.compare(
                row[property],
                expected,
              );

              return {
                '>=': order >= 0,
                '<=': order <= 0,
                '!=': order !== 0,
                '=': order === 0,
                '>': order > 0,
                '<': order < 0,
              }[operator]!;
            };
          }
        }

        throw new Error(`Fake stats API can't parse "${clause}"`);
      });
  }

  /**
   * Parses a cayenne literal.
   *
   * @param {string} raw Literal.
   * @returns {string | number} The value.
   */
  private static value(raw: string): string | number {
    const trimmed = raw.trim();

    return trimmed.startsWith('"') ? trimmed.slice(
      1,
      -1,
    ) : Number(trimmed);
  }

  /**
   * Compares two values; missing values sort lowest.
   *
   * @param {unknown} a First value.
   * @param {unknown} b Second value.
   * @returns {number} Sort order.
   */
  private static compare(
    a: unknown,
    b: unknown,
  ): number {
    if (a === b) {
      return 0;
    }

    if (a === null || a === undefined) {
      return -1;
    }

    if (b === null || b === undefined) {
      return 1;
    }

    return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b));
  }
}
