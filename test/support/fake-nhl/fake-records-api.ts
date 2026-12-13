// Local Imports
import { FakeStatsApi } from './fake-stats-api';
import { FakeRandom } from './fake-random';
import { FakeLeague } from './fake-league';

// Types
import type {
  FakePlayer,
  FakeTeam,
} from './fake-league';
import type { FakeResponse } from './fake-web-api';

/**
 * A records API row.
 */
type Row = Record<string, unknown>;

/**
 * Serves `records.nhl.com/site/api` from the fake league: franchise totals and history, career leaders, trophies and award results.
 */
export class FakeRecordsApi {
  /**
   * Former team names and the franchise (current abbreviation) they belong to.
   */
  private static readonly FORMER: readonly (readonly [string, string, string, number, number])[] = [
    ['HFD', 'Hartford Whalers', 'CAR', 19791980, 19961997],
    ['QUE', 'Quebec Nordiques', 'COL', 19791980, 19941995],
    ['MNS', 'Minnesota North Stars', 'DAL', 19671968, 19921993],
    ['ATL', 'Atlanta Thrashers', 'WPG', 19992000, 20102011],
    ['WIN', 'Winnipeg Jets', 'UTA', 19791980, 19951996],
    ['PHX', 'Phoenix Coyotes', 'UTA', 19961997, 20132014],
    ['ARI', 'Arizona Coyotes', 'UTA', 20142015, 20232024],
  ];

  /**
   * Trophies: ID, name, category (1 team, 2 player, 3 coach), description.
   */
  private static readonly TROPHIES: readonly (readonly [number, string, number, string])[] = [
    [1, 'Stanley Cup', 1, 'NHL Champion'],
    [2, 'Jack Adams Award', 3, 'Coach of the Year'],
    [4, 'Calder Memorial Trophy', 2, 'Rookie of the Year'],
    [7, 'Conn Smythe Trophy', 2, 'Playoff MVP'],
    [8, 'Hart Memorial Trophy', 2, 'MVP of Regular Season'],
    [11, 'James Norris Memorial Trophy', 2, 'Best Defenseman'],
    [14, 'Presidents’ Trophy', 1, 'Best Regular Season Record'],
    [16, 'Art Ross Trophy', 2, 'Scoring Leader'],
    [18, 'Vezina Trophy', 2, 'Best Goaltender'],
  ];

  /**
   * Seasons with award results.
   */
  private static readonly AWARD_SEASONS = Array.from(
    {
      length: 11,
    },
    (_: unknown, index: number): number => ((2015 + index) * 10000) + 2016 + index,
  );

  /**
   * Answers a records request.
   *
   * @param {URL} url Request URL.
   * @returns {FakeResponse | undefined} The response, or undefined if no route matches.
   */
  static respond(url: URL): FakeResponse | undefined {
    const path = url.pathname.replace(
      /^\/site\/api\//,
      '',
    );
    const rows: Record<string, () => Row[]> = {
      'franchise-team-totals': (): Row[] => (FakeRecordsApi.teamTotals()),
      'franchise-detail': (): Row[] => (FakeRecordsApi.details()),
      'trophy': (): Row[] => (FakeRecordsApi.trophies()),
      'award-details': (): Row[] => (FakeRecordsApi.awards()),
      'skater-career-scoring-regular-season': (): Row[] => (FakeRecordsApi.careers(false)),
      'goalie-career-stats': (): Row[] => (FakeRecordsApi.careers(true)),
    };
    const build = rows[path];

    return build ? {
      status: 200,
      body: FakeStatsApi.select(
        build(),
        url.searchParams.has('limit') ? url.searchParams : new URLSearchParams({
          ...Object.fromEntries(url.searchParams),
          limit: '100000',
        }),
      ),
    } : undefined;
  }

  /**
   * Regular season and playoff totals for every team name of every franchise.
   *
   * @returns {Row[]} The rows.
   */
  private static teamTotals(): Row[] {
    const names = [
      ...FakeLeague.teams().map((team: FakeTeam): [string, string, number, number, number | null, boolean] => ([
        team.abbrev,
        team.name,
        team.id,
        1990 + (team.id % 30),
        null,
        true,
      ])),
      ...FakeRecordsApi.FORMER.map(([abbrev, name, franchise, first, last]: readonly [string, string, string, number, number]): [string, string, number, number, number | null, boolean] => ([
        abbrev,
        name,
        FakeLeague.team(franchise)!.id,
        Math.floor(first / 10000),
        last,
        false,
      ])),
    ];

    return names.flatMap(([abbrev, name, franchiseId, firstYear, last, active]: [string, string, number, number, number | null, boolean]): Row[] => ([2, 3].map((gameTypeId: number): Row => {
      const random = new FakeRandom(
        'franchise',
        abbrev,
        gameTypeId,
      );
      const games = gameTypeId === 2 ? random.int(
        1000,
        4000,
      ) : random.int(
        40,
        400,
      );
      const wins = Math.floor(games * 0.48);
      const losses = Math.floor(games * 0.42);

      return {
        franchiseId,
        teamId: active ? franchiseId : null,
        teamName: name,
        triCode: abbrev,
        activeTeam: active,
        gameTypeId,
        firstSeasonId: (firstYear * 10000) + firstYear + 1,
        lastSeasonId: last,
        gamesPlayed: games,
        wins,
        losses,
        ties: gameTypeId === 2 ? random.int(
          0,
          200,
        ) : 0,
        overtimeLosses: games - wins - losses,
        points: gameTypeId === 2 ? (wins * 2) + (games - wins - losses) : null,
        goalsFor: games * 3,
        goalsAgainst: (games * 3) - random.int(
          -200,
          200,
        ),
        cups: random.int(
          0,
          3,
        ),
        playoffSeasons: gameTypeId === 3 ? Math.floor(games / 8) : null,
        seriesWins: gameTypeId === 3 ? Math.floor(games / 12) : null,
        seriesLosses: gameTypeId === 3 ? Math.floor(games / 14) : null,
      };
    })));
  }

  /**
   * History pages with captains, coaches, general managers and retired numbers as HTML lists.
   *
   * @returns {Row[]} The pages.
   */
  private static details(): Row[] {
    return FakeLeague.teams().map((team: FakeTeam): Row => {
      const random = new FakeRandom(
        'history',
        team.abbrev,
      );
      const people = (role: string, count: number): string => (`<ul class="striped-list">\r\n${Array.from(
        {
          length: count,
        },
        (_: unknown, index: number): string => {
          const year = 2026 - (index * 4);

          return `\t<li>${random.pick(['Sam', 'Alex', 'Jordan', 'Casey'])} ${role}${index + 1}: Oct. 1, ${year - 4} &ndash;&nbsp;${index ? `April 10, ${year}` : 'Present'}</li>`;
        },
      ).join('\r\n')}\r\n</ul>`);

      return {
        id: team.id,
        active: true,
        firstSeasonId: 19901991,
        teamAbbrev: team.abbrev,
        teamFullName: team.name,
        captainHistory: people(
          'Captain',
          3,
        ),
        coachingHistory: people(
          'Coach',
          4,
        ),
        generalManagerHistory: people(
          'Manager',
          2,
        ),
        retiredNumbersSummary: `<ul class="striped-list">\r\n\t<li>${random.int(
          2,
          99,
        )} &ndash;&nbsp;Retired Player (1990-2005)</li>\r\n</ul>`,
      };
    });
  }

  /**
   * Every trophy.
   *
   * @returns {Row[]} The trophies.
   */
  private static trophies(): Row[] {
    return FakeRecordsApi.TROPHIES.map(([id, name, categoryId, briefDescription]: readonly [number, string, number, string]): Row => ({
      id,
      name,
      shortName: name.split(' ')[0],
      categoryId,
      briefDescription,
    }));
  }

  /**
   * Award results: a winner and two finalists per trophy and season. Team trophies list several players of the winning team, as the real data does.
   *
   * @returns {Row[]} The results.
   */
  private static awards(): Row[] {
    const active = FakeLeague.players().filter((player: FakePlayer): boolean => (player.active));
    let id = 0;

    return FakeRecordsApi.AWARD_SEASONS.flatMap((seasonId: number): Row[] => (FakeRecordsApi.TROPHIES.flatMap(([trophyId, , categoryId]: readonly [number, string, number, string]): Row[] => {
      const random = new FakeRandom(
        'award',
        trophyId,
        seasonId,
      );

      if (categoryId === 1) {
        const team = random.pick(FakeLeague.teams());

        return FakeLeague.roster(team.abbrev).slice(
          0,
          3,
        )
          .map((player: FakePlayer): Row => ({
            id: ++id,
            trophyId,
            seasonId,
            status: 'WINNER',
            fullName: `${player.first} ${player.last}`,
            playerId: player.id,
            teamId: team.id,
          }));
      }

      const candidates = trophyId === 16 && seasonId === 20252026 ? [FakeLeague.player(8990001)!, ...random.shuffle(active).slice(0, 2)] : random.shuffle(active).slice(
        0,
        3,
      );

      return candidates.map((player: FakePlayer, index: number): Row => ({
        id: ++id,
        trophyId,
        seasonId,
        status: ['WINNER', 'RUNNER_UP', 'FINALIST'][index],
        fullName: `${player.first} ${player.last}`,
        playerId: player.id,
        teamId: FakeLeague.team(player.team!)!.id,
      }));
    })));
  }

  /**
   * Career totals with each franchise, from the fake players on its current roster.
   *
   * @param {boolean} goalies Goalies instead of skaters.
   * @returns {Row[]} The rows.
   */
  private static careers(goalies: boolean): Row[] {
    return FakeLeague.players().filter((player: FakePlayer): boolean => (Boolean(player.team) && (player.position === 'G') === goalies))
      .map((player: FakePlayer): Row => {
        const random = new FakeRandom(
          'career',
          player.id,
        );
        const games = random.int(
          50,
          1100,
        );
        const goals = goalies ? 0 : random.int(
          0,
          Math.floor(games / 2),
        );
        const assists = goalies ? 0 : random.int(
          0,
          games,
        );

        return {
          franchiseId: FakeLeague.team(player.team!)!.id,
          gameTypeId: 2,
          playerId: player.id,
          firstName: player.first,
          lastName: player.last,
          positionCode: player.position,
          gamesPlayed: games,
          goals,
          assists,
          points: goals + assists,
          wins: goalies ? Math.floor(games / 2) : undefined,
          shutouts: goalies ? random.int(
            0,
            40,
          ) : undefined,
          goalsAgainstAverage: goalies ? random.int(
            200,
            320,
          ) / 100 : undefined,
          firstSeasonForGameType: 20162017,
          lastSeasonForGameType: 20262027,
          activePlayer: true,
        };
      });
  }
}
