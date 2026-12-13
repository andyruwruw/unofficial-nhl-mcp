// Local Imports
import { FakeRandom } from './fake-random';
import { FakeLeague } from './fake-league';
import { FakeStats } from './fake-stats';

// Types
import type {
  FakePlayer,
  FakeResult,
  FakeGame,
  FakeTeam,
} from './fake-league';
import type { FakeResponse } from './fake-web-api';

/**
 * A CSV row as values in header order.
 */
type Values = (string | number)[];

/**
 * Serves MoneyPuck season summary CSVs from the fake league.
 */
export class FakeMoneyPuckApi {
  /**
   * Game states MoneyPuck splits every row by.
   */
  private static readonly SITUATIONS = ['all', '5on5', '5on4', '4on5', 'other'];

  /**
   * Share of ice time and events per situation.
   */
  private static readonly SHARE: Readonly<Record<string, number>> = {
    'all': 1,
    '5on5': 0.8,
    '5on4': 0.1,
    '4on5': 0.08,
    'other': 0.02,
  };

  /**
   * Headers per file. Like the real teams file, it repeats the team column.
   */
  private static readonly HEADERS: Readonly<Record<string, string[]>> = {
    skaters: ['playerId', 'season', 'name', 'team', 'position', 'situation', 'games_played', 'icetime', 'gameScore', 'onIce_xGoalsPercentage', 'onIce_corsiPercentage', 'onIce_fenwickPercentage', 'I_F_xGoals', 'I_F_goals', 'I_F_points', 'I_F_shotsOnGoal', 'I_F_shotAttempts', 'I_F_highDangerShots', 'I_F_highDangerGoals'],
    goalies: ['playerId', 'season', 'name', 'team', 'position', 'situation', 'games_played', 'icetime', 'xGoals', 'goals', 'ongoal', 'highDangerShots', 'highDangerGoals'],
    teams: ['team', 'season', 'name', 'team', 'position', 'situation', 'games_played', 'xGoalsPercentage', 'corsiPercentage', 'fenwickPercentage', 'iceTime', 'xGoalsFor', 'goalsFor', 'highDangerShotsFor', 'xGoalsAgainst', 'goalsAgainst', 'highDangerShotsAgainst'],
    lines: ['lineId', 'season', 'name', 'team', 'position', 'situation', 'games_played', 'icetime', 'xGoalsPercentage', 'corsiPercentage', 'xGoalsFor', 'goalsFor', 'xGoalsAgainst', 'goalsAgainst'],
  };

  /**
   * Answers a MoneyPuck request.
   *
   * @param {URL} url Request URL.
   * @returns {FakeResponse | undefined} The response, or undefined if no route matches.
   */
  static respond(url: URL): FakeResponse | undefined {
    const match = /^\/moneypuck\/playerData\/seasonSummary\/(\d{4})\/(regular|playoffs)\/(skaters|goalies|teams|lines)\.csv$/.exec(url.pathname);
    if (!match) {
      return undefined;
    }

    const year = Number(match[1]);
    const current = Math.floor(FakeLeague.SEASON / 10000);
    if (year > current || (match[2] === 'playoffs' && year === current)) {
      return {
        status: 404,
        body: 'Not Found',
      };
    }

    const file = match[3]!;
    const rows = {
      skaters: (): Values[] => (FakeMoneyPuckApi.players(year, false)),
      goalies: (): Values[] => (FakeMoneyPuckApi.players(year, true)),
      teams: (): Values[] => (FakeMoneyPuckApi.teams(year)),
      lines: (): Values[] => (FakeMoneyPuckApi.lines(year)),
    }[file]!();

    return {
      status: 200,
      body: [
        FakeMoneyPuckApi.HEADERS[file]!.join(','),
        ...rows.map((values: Values): string => (values.join(','))),
      ].join('\n'),
    };
  }

  /**
   * A share between low and high.
   *
   * @param {FakeRandom} random Random stream.
   * @param {number} low Lowest value.
   * @param {number} high Highest value.
   * @returns {number} The share, two decimals.
   */
  private static share(
    random: FakeRandom,
    low: number,
    high: number,
  ): number {
    return random.int(
      low * 100,
      high * 100,
    ) / 100;
  }

  /**
   * Skater or goalie rows, one per situation.
   *
   * @param {number} year Season start year.
   * @param {boolean} goalies Goalies instead of skaters.
   * @returns {Values[]} The rows.
   */
  private static players(
    year: number,
    goalies: boolean,
  ): Values[] {
    const season = (year * 10000) + year + 1;

    return FakeLeague.players().filter((player: FakePlayer): boolean => (player.active && (player.position === 'G') === goalies))
      .flatMap((player: FakePlayer): Values[] => {
        const totals = FakeStats.totals(
          player,
          season,
          2,
        );
        if (!totals.gamesPlayed) {
          return [];
        }

        const random = new FakeRandom(
          'moneypuck',
          player.id,
          year,
        );
        const base = [
          player.id,
          year,
          `${player.first} ${player.last}`,
          player.team!,
          player.position,
        ];

        return FakeMoneyPuckApi.SITUATIONS.map((situation: string): Values => {
          const share = FakeMoneyPuckApi.SHARE[situation]!;
          const icetime = Math.round(totals.avgToi * totals.gamesPlayed * share);

          if (goalies) {
            const shots = Math.round(totals.shotsAgainst * share);
            const goals = Math.round(totals.goalsAgainst * share);

            return [
              ...base,
              situation,
              totals.gamesPlayed,
              icetime,
              CsvNumber.round(goals + FakeMoneyPuckApi.share(random, -3, 6)),
              goals,
              shots,
              Math.round(shots * 0.15),
              Math.round(goals * 0.4),
            ];
          }

          const goals = Math.round(totals.goals * share);

          return [
            ...base,
            situation,
            totals.gamesPlayed,
            icetime,
            CsvNumber.round(totals.points * 0.9 * share),
            FakeMoneyPuckApi.share(random, 0.35, 0.65),
            FakeMoneyPuckApi.share(random, 0.35, 0.65),
            FakeMoneyPuckApi.share(random, 0.35, 0.65),
            CsvNumber.round(goals + FakeMoneyPuckApi.share(random, -2, 2)),
            goals,
            Math.round(totals.points * share),
            Math.round(totals.shots * share),
            Math.round(totals.shots * 1.8 * share),
            Math.round(totals.shots * 0.25 * share),
            Math.round(goals * 0.5),
          ];
        });
      });
  }

  /**
   * Team rows, one per situation.
   *
   * @param {number} year Season start year.
   * @returns {Values[]} The rows.
   */
  private static teams(year: number): Values[] {
    return FakeLeague.teams().flatMap((team: FakeTeam): Values[] => {
      const random = new FakeRandom(
        'moneypuck-team',
        team.abbrev,
        year,
      );
      const games = year === Math.floor(FakeLeague.SEASON / 10000) ? 32 : 82;

      return FakeMoneyPuckApi.SITUATIONS.map((situation: string): Values => {
        const share = FakeMoneyPuckApi.SHARE[situation]!;
        const xFor = CsvNumber.round(games * 3 * share * FakeMoneyPuckApi.share(random, 0.8, 1.2));
        const xAgainst = CsvNumber.round(games * 3 * share * FakeMoneyPuckApi.share(random, 0.8, 1.2));

        return [
          team.abbrev,
          year,
          team.abbrev,
          team.abbrev,
          'Team Level',
          situation,
          games,
          CsvNumber.round(xFor / (xFor + xAgainst)),
          FakeMoneyPuckApi.share(random, 0.4, 0.6),
          FakeMoneyPuckApi.share(random, 0.4, 0.6),
          Math.round(games * 3600 * share),
          xFor,
          Math.round(xFor * FakeMoneyPuckApi.share(random, 0.8, 1.2)),
          Math.round(xFor * 0.3),
          xAgainst,
          Math.round(xAgainst * FakeMoneyPuckApi.share(random, 0.8, 1.2)),
          Math.round(xAgainst * 0.3),
        ];
      });
    });
  }

  /**
   * 5-on-5 forward lines and defense pairs from each team's latest lineup.
   *
   * @param {number} year Season start year.
   * @returns {Values[]} The rows.
   */
  private static lines(year: number): Values[] {
    return FakeLeague.teams().flatMap((team: FakeTeam): Values[] => {
      const game = FakeLeague.games().filter((candidate: FakeGame): boolean => (candidate.gameType === 2 && FakeLeague.isFinal(candidate) && (candidate.away === team.abbrev || candidate.home === team.abbrev)))
        .at(-1);
      const result: FakeResult | undefined = game ? FakeLeague.result(game) : undefined;
      if (!game || !result) {
        return [];
      }

      const lineup = result.dressed[game.away === team.abbrev ? 'away' : 'home'];
      const random = new FakeRandom(
        'moneypuck-lines',
        team.abbrev,
        year,
      );
      const groups: [number[], string][] = [
        ...[0, 3, 6, 9].map((start: number): [number[], string] => ([
          lineup.slice(
            start,
            start + 3,
          ),
          'line',
        ])),
        ...[12, 14, 16].map((start: number): [number[], string] => ([
          lineup.slice(
            start,
            start + 2,
          ),
          'pairing',
        ])),
      ];

      return groups.map(([ids, position]: [number[], string], index: number): Values => {
        const xFor = FakeMoneyPuckApi.share(random, 2, 15);
        const xAgainst = FakeMoneyPuckApi.share(random, 2, 15);

        return [
          ids.join(''),
          year,
          ids.map((id: number): string => (FakeLeague.player(id)!.last)).join('-'),
          team.abbrev,
          position,
          '5on5',
          30 - index,
          (400 - (index * 40)) * 60,
          CsvNumber.round(xFor / (xFor + xAgainst)),
          FakeMoneyPuckApi.share(random, 0.4, 0.6),
          xFor,
          Math.round(xFor),
          xAgainst,
          Math.round(xAgainst),
        ];
      });
    });
  }
}

/**
 * Rounding for CSV numbers.
 */
class CsvNumber {
  /**
   * Rounds to two decimals.
   *
   * @param {number} value Value.
   * @returns {number} The rounded value.
   */
  static round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
