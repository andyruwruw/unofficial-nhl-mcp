// Local Imports
import { FakeRandom } from './fake-random';
import { FakeLeague } from './fake-league';
import { FakeStats } from './fake-stats';

// Types
import type {
  FakePlayer,
  FakeGame,
} from './fake-league';
import type { FakeTotals } from './fake-stats';
import type { FakeResponse } from './fake-web-api';

/**
 * Fake `api-web.nhle.com` endpoints beyond the core ones: NHL Edge tracking, partner odds and the leaders snapshot.
 */
export class FakeWebExtras {
  /**
   * Seasons with Edge data.
   */
  private static readonly EDGE_SEASONS = [20212022, 20222023, 20232024, 20242025, 20252026, 20262027];

  /**
   * Ice areas Edge reports shots for.
   */
  private static readonly AREAS = ['Crease', 'Low Slot', 'High Slot', 'L Circle', 'R Circle', 'L Point', 'R Point', 'Center Point', 'Behind the Net'];

  /**
   * Answers an extra endpoint.
   *
   * @param {string} path Path after `/v1/`.
   * @param {URLSearchParams} params Query parameters.
   * @returns {FakeResponse | undefined} The response, or undefined if no route matches.
   */
  static respond(
    path: string,
    params: URLSearchParams,
  ): FakeResponse | undefined {
    const edge = /^edge\/(skater|goalie)-detail\/(\d+)\/(\d{8})\/([23])$/.exec(path);
    if (edge) {
      return FakeWebExtras.edge(
        edge[1] as 'skater' | 'goalie',
        Number(edge[2]),
        Number(edge[3]),
        Number(edge[4]),
      );
    }

    if (/^partner-game\/[A-Z]{2}\/now$/.test(path)) {
      return FakeWebExtras.ok(FakeWebExtras.odds(path.split('/')[1]!));
    }

    const leaders = /^(skater|goalie)-stats-leaders\/(\d{8})\/([23])$/.exec(path);
    if (leaders) {
      return FakeWebExtras.ok(FakeWebExtras.leaders(
        leaders[1] as 'skater' | 'goalie',
        Number(leaders[2]),
        Number(leaders[3]),
        Number(params.get('limit') ?? 5),
      ));
    }

    return undefined;
  }

  /**
   * A 200 response.
   *
   * @param {unknown} body Body.
   * @returns {FakeResponse} The response.
   */
  private static ok(body: unknown): FakeResponse {
    return {
      status: 200,
      body,
    };
  }

  /**
   * A percentile between 0 and 1.
   *
   * @param {FakeRandom} random Random stream.
   * @returns {number} The percentile.
   */
  private static percentile(random: FakeRandom): number {
    return random.int(
      5,
      999,
    ) / 1000;
  }

  /**
   * A measurement in both unit systems.
   *
   * @param {FakeRandom} random Random stream.
   * @param {number} low Lowest imperial value.
   * @param {number} high Highest imperial value.
   * @param {number} average League average, imperial.
   * @param {number} factor Imperial to metric factor.
   * @returns {Record<string, unknown>} The measurement.
   */
  private static measure(
    random: FakeRandom,
    low: number,
    high: number,
    average: number,
    factor: number,
  ): Record<string, unknown> {
    const imperial = random.int(
      low * 100,
      high * 100,
    ) / 100;

    return {
      imperial,
      metric: imperial * factor,
      percentile: FakeWebExtras.percentile(random),
      leagueAvg: {
        imperial: average,
        metric: average * factor,
      },
    };
  }

  /**
   * Edge tracking for a player. Like the real API, it 404s for playoffs that haven't been played.
   *
   * @param {'skater' | 'goalie'} kind Skater or goalie endpoint.
   * @param {number} id Player ID.
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @returns {FakeResponse} The tracking data.
   */
  private static edge(
    kind: 'skater' | 'goalie',
    id: number,
    season: number,
    gameType: number,
  ): FakeResponse {
    const player = FakeLeague.player(id);
    if (!player || (kind === 'goalie') !== (player.position === 'G') || (gameType === 3 && season === FakeLeague.SEASON)) {
      return {
        status: 404,
        body: 'Not Found',
      };
    }

    const random = new FakeRandom(
      'edge',
      id,
    );
    const seasons = FakeWebExtras.EDGE_SEASONS.map((season: number): Record<string, unknown> => ({
      id: season,
      gameTypes: season === FakeLeague.SEASON ? [2] : [2, 3],
    }));

    if (kind === 'goalie') {
      return FakeWebExtras.ok({
        seasonsWithEdgeStats: seasons,
        stats: Object.fromEntries(['goalsAgainstAvg', 'gamesAbove900', 'goalDifferentialPer60', 'goalSupportAvg', 'pointPctg'].map((key: string): [string, Record<string, unknown>] => ([
          key,
          {
            value: random.int(
              40,
              320,
            ) / 100,
            percentile: FakeWebExtras.percentile(random),
            leagueAvg: 1.5,
          },
        ]))),
        shotLocationSummary: ['all', 'high', 'long', 'mid'].map((locationCode: string): Record<string, unknown> => {
          const saves = random.int(
            50,
            600,
          );
          const goalsAgainst = random.int(
            2,
            60,
          );

          return {
            locationCode,
            saves,
            goalsAgainst,
            savePctg: saves / (saves + goalsAgainst),
            savePctgPercentile: FakeWebExtras.percentile(random),
          };
        }),
        shotLocationDetails: FakeWebExtras.AREAS.map((area: string): Record<string, unknown> => ({
          area,
          saves: random.int(
            0,
            120,
          ),
          savePctg: random.int(
            800,
            1000,
          ) / 1000,
        })),
      });
    }

    return FakeWebExtras.ok({
      seasonsWithEdgeStats: seasons,
      topShotSpeed: FakeWebExtras.measure(
        random,
        75,
        102,
        83.6,
        1.609,
      ),
      skatingSpeed: {
        speedMax: FakeWebExtras.measure(
          random,
          20,
          24.9,
          22.2,
          1.609,
        ),
        burstsOver20: {
          value: random.int(
            0,
            300,
          ),
          percentile: FakeWebExtras.percentile(random),
          leagueAvg: {
            value: 34.6,
          },
        },
      },
      totalDistanceSkated: FakeWebExtras.measure(
        random,
        20,
        150,
        54.7,
        1.609,
      ),
      distanceMaxGame: FakeWebExtras.measure(
        random,
        2,
        4.9,
        2.9,
        1.609,
      ),
      sogSummary: ['all', 'high', 'long', 'mid'].map((locationCode: string): Record<string, unknown> => {
        const shots = random.int(
          3,
          100,
        );
        const goals = random.int(
          0,
          Math.floor(shots / 5),
        );

        return {
          locationCode,
          shots,
          shotsPercentile: FakeWebExtras.percentile(random),
          goals,
          goalsPercentile: FakeWebExtras.percentile(random),
          shootingPctg: goals / shots,
        };
      }),
      sogDetails: FakeWebExtras.AREAS.map((area: string): Record<string, unknown> => ({
        area,
        shots: random.int(
          0,
          40,
        ),
        shotsPercentile: FakeWebExtras.percentile(random),
      })),
      zoneTimeDetails: {
        offensiveZonePctg: 0.44,
        offensiveZonePercentile: FakeWebExtras.percentile(random),
        neutralZonePctg: 0.17,
        neutralZonePercentile: FakeWebExtras.percentile(random),
        defensiveZonePctg: 0.39,
        defensiveZonePercentile: FakeWebExtras.percentile(random),
      },
    });
  }

  /**
   * Odds for yesterday's, today's and tomorrow's games. Like the real feed, finished games keep their last in-game odds.
   *
   * @param {string} country Country code.
   * @returns {Record<string, unknown>} The odds.
   */
  private static odds(country: string): Record<string, unknown> {
    const days = [FakeLeague.addDays(FakeLeague.TODAY, -1), FakeLeague.TODAY, FakeLeague.addDays(FakeLeague.TODAY, 1)];

    return {
      currentOddsDate: FakeLeague.TODAY,
      lastUpdatedUTC: `${FakeLeague.TODAY}T16:00:00Z`,
      bettingPartner: {
        partnerId: 1,
        country: country === 'US' ? 'USA' : country,
        name: country === 'US' ? 'Fake Sportsbook US' : `Fake Sportsbook ${country}`,
      },
      games: FakeLeague.games().filter((game: FakeGame): boolean => (days.includes(game.date)))
        .map((game: FakeGame): Record<string, unknown> => {
          const random = new FakeRandom(
            'odds',
            game.id,
          );
          const favorite = random.int(
            110,
            220,
          );
          const homeFavored = random.chance(0.6);
          const total = random.pick([5.5, 6.5]);
          const side = (abbrev: string, favored: boolean): Record<string, unknown> => ({
            id: FakeLeague.team(abbrev)!.id,
            abbrev,
            odds: [
              {
                description: 'MONEY_LINE_2_WAY',
                value: favored ? -favorite : favorite - 20,
                qualifier: '',
              },
              {
                description: 'MONEY_LINE_3_WAY',
                value: favored ? 110 : 190,
                qualifier: '',
              },
              {
                description: 'PUCK_LINE',
                value: favored ? 180 : -220,
                qualifier: favored ? '-1.5' : '+1.5',
              },
              {
                description: 'OVER_UNDER',
                value: -110,
                qualifier: `${favored ? 'O' : 'U'}${total}`,
              },
            ],
          });

          return {
            gameId: game.id,
            gameType: game.gameType,
            startTimeUTC: `${FakeLeague.addDays(
              game.date,
              1,
            )}T00:00:00Z`,
            awayTeam: side(
              game.away,
              !homeFavored,
            ),
            homeTeam: {
              ...side(
                game.home,
                homeFavored,
              ),
              odds: [
                ...(side(
                  game.home,
                  homeFavored,
                ).odds as unknown[]),
                {
                  description: 'MONEY_LINE_3_WAY',
                  value: 300,
                  qualifier: 'Draw',
                },
              ],
            },
          };
        }),
    };
  }

  /**
   * The leaders snapshot, computed from fake season totals.
   *
   * @param {'skater' | 'goalie'} kind Skaters or goalies.
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @param {number} limit Players per category.
   * @returns {Record<string, unknown[]>} Leaders by category.
   */
  private static leaders(
    kind: 'skater' | 'goalie',
    season: number,
    gameType: number,
    limit: number,
  ): Record<string, unknown[]> {
    const players = FakeLeague.players().filter((player: FakePlayer): boolean => (player.active && (kind === 'goalie') === (player.position === 'G')))
      .map((player: FakePlayer): [FakePlayer, FakeTotals] => ([
        player,
        FakeStats.totals(
          player,
          season,
          gameType,
        ),
      ]))
      .filter(([, totals]: [FakePlayer, FakeTotals]): boolean => (totals.gamesPlayed > 0));
    const categories: Record<string, (totals: FakeTotals) => number> = kind === 'goalie' ? {
      wins: (totals: FakeTotals): number => (totals.wins),
      shutouts: (totals: FakeTotals): number => (totals.shutouts),
      savePctg: (totals: FakeTotals): number => (totals.savePctg),
      goalsAgainstAverage: (totals: FakeTotals): number => (-totals.goalsAgainstAvg),
    } : {
      points: (totals: FakeTotals): number => (totals.points),
      goals: (totals: FakeTotals): number => (totals.goals),
      assists: (totals: FakeTotals): number => (totals.assists),
      plusMinus: (totals: FakeTotals): number => (totals.plusMinus),
      goalsPp: (totals: FakeTotals): number => (totals.powerPlayGoals),
      goalsSh: (totals: FakeTotals): number => (totals.shorthandedGoals),
      penaltyMins: (totals: FakeTotals): number => (totals.pim),
      toi: (totals: FakeTotals): number => (totals.avgToi),
    };

    return Object.fromEntries(Object.entries(categories).map(([key, read]: [string, (totals: FakeTotals) => number]): [string, unknown[]] => ([
      key,
      [...players].sort((a: [FakePlayer, FakeTotals], b: [FakePlayer, FakeTotals]): number => (read(b[1]) - read(a[1]) || a[0].id - b[0].id))
        .slice(
          0,
          limit,
        )
        .map(([player, totals]: [FakePlayer, FakeTotals]): Record<string, unknown> => ({
          id: player.id,
          firstName: {
            default: player.first,
          },
          lastName: {
            default: player.last,
          },
          teamAbbrev: player.team,
          position: player.position,
          value: Math.abs(read(totals)),
        })),
    ])));
  }
}
