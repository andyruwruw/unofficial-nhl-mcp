// Local Imports
import { FakeRandom } from './fake-random';
import { FakeLeague } from './fake-league';

// Types
import type {
  FakePlayer,
  FakeLine,
  FakeGame,
} from './fake-league';

/**
 * One game in a player's log.
 */
export interface FakeLogEntry {
  /**
   * Game ID.
   */
  gameId: number;

  /**
   * Game date.
   */
  gameDate: string;

  /**
   * 2 regular season, 3 playoffs.
   */
  gameTypeId: number;

  /**
   * Player's team.
   */
  teamAbbrev: string;

  /**
   * Opponent.
   */
  opponentAbbrev: string;

  /**
   * H or R.
   */
  homeRoadFlag: 'H' | 'R';

  /**
   * Player's stats.
   */
  line: FakeLine;
}

/**
 * A player's totals over a span of games.
 */
export interface FakeTotals {
  gamesPlayed: number;
  goals: number;
  assists: number;
  points: number;
  plusMinus: number;
  pim: number;
  powerPlayGoals: number;
  powerPlayPoints: number;
  shorthandedGoals: number;
  gameWinningGoals: number;
  otGoals: number;
  shots: number;
  shootingPctg: number;
  avgToi: number;
  faceoffWinningPctg?: number;
  hits: number;
  blockedShots: number;
  giveaways: number;
  takeaways: number;
  gamesStarted: number;
  wins: number;
  losses: number;
  otLosses: number;
  shotsAgainst: number;
  goalsAgainst: number;
  saves: number;
  savePctg: number;
  goalsAgainstAvg: number;
  shutouts: number;
}

/**
 * Player stats in the fake league: game logs from played games this season, invented logs for past seasons, and totals summed from them.
 */
export class FakeStats {
  /**
   * Memoized logs by player, season and game type.
   */
  private static readonly logs = new Map<string, FakeLogEntry[]>();

  /**
   * A player's games, oldest first.
   *
   * @param {FakePlayer} player The player.
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @returns {FakeLogEntry[]} The games.
   */
  static log(
    player: FakePlayer,
    season: number,
    gameType: number,
  ): FakeLogEntry[] {
    const key = `${player.id}:${season}:${gameType}`;
    let log = FakeStats.logs.get(key);

    if (!log) {
      log = season === FakeLeague.SEASON ? FakeStats.played(
        player,
        gameType,
      ) : FakeStats.invented(
        player,
        season,
        gameType,
      );
      FakeStats.logs.set(
        key,
        log,
      );
    }

    return log;
  }

  /**
   * A player's totals for a season.
   *
   * @param {FakePlayer} player The player.
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @returns {FakeTotals} The totals.
   */
  static totals(
    player: FakePlayer,
    season: number,
    gameType: number,
  ): FakeTotals {
    return FakeStats.sum(FakeStats.log(
      player,
      season,
      gameType,
    ));
  }

  /**
   * Seasons a player has played in the NHL, oldest first.
   *
   * @param {FakePlayer} player The player.
   * @returns {number[]} Season IDs.
   */
  static seasons(player: FakePlayer): number[] {
    const last = player.retired?.season ?? FakeLeague.SEASON;
    const lastStart = Math.floor(last / 10000);
    const firstStart = Math.max(
      Number(player.birthDate.slice(
        0,
        4,
      )) + 20,
      lastStart - 14,
    );
    const seasons: number[] = [];

    for (let start = Math.min(
      firstStart,
      lastStart,
    ); start <= lastStart; start++) {
      seasons.push((start * 10000) + start + 1);
    }

    return seasons;
  }

  /**
   * Sums log entries.
   *
   * @param {FakeLogEntry[]} log Entries.
   * @returns {FakeTotals} The totals.
   */
  static sum(log: FakeLogEntry[]): FakeTotals {
    const total = (key: keyof FakeLine): number => (log.reduce((sum: number, entry: FakeLogEntry): number => (sum + Number(entry.line[key] ?? 0)), 0));
    const faceoffs = log.filter((entry: FakeLogEntry): boolean => (entry.line.faceoffPct !== undefined));
    const goals = total('goals');
    const shots = total('shots');
    const shotsAgainst = total('shotsAgainst');
    const goalsAgainst = total('goalsAgainst');
    const decisions = log.map((entry: FakeLogEntry): string | undefined => (entry.line.decision));
    const minutes = total('toi') / 60;

    return {
      gamesPlayed: log.length,
      goals,
      assists: total('assists'),
      points: goals + total('assists'),
      plusMinus: total('plusMinus'),
      pim: total('pim'),
      powerPlayGoals: total('powerPlayGoals'),
      powerPlayPoints: total('powerPlayPoints'),
      shorthandedGoals: total('shorthandedGoals'),
      gameWinningGoals: total('gameWinningGoals'),
      otGoals: total('otGoals'),
      shots,
      shootingPctg: shots ? goals / shots : 0,
      avgToi: log.length ? Math.round(total('toi') / log.length) : 0,
      faceoffWinningPctg: faceoffs.length ? faceoffs.reduce((sum: number, entry: FakeLogEntry): number => (sum + entry.line.faceoffPct!), 0) / faceoffs.length : undefined,
      hits: total('hits'),
      blockedShots: total('blockedShots'),
      giveaways: total('giveaways'),
      takeaways: total('takeaways'),
      gamesStarted: log.filter((entry: FakeLogEntry): boolean => (entry.line.starter === true)).length,
      wins: decisions.filter((decision: string | undefined): boolean => (decision === 'W')).length,
      losses: decisions.filter((decision: string | undefined): boolean => (decision === 'L')).length,
      otLosses: decisions.filter((decision: string | undefined): boolean => (decision === 'O')).length,
      shotsAgainst,
      goalsAgainst,
      saves: shotsAgainst - goalsAgainst,
      savePctg: shotsAgainst ? (shotsAgainst - goalsAgainst) / shotsAgainst : 0,
      goalsAgainstAvg: minutes ? (goalsAgainst * 60) / minutes : 0,
      shutouts: log.filter((entry: FakeLogEntry): boolean => (entry.line.starter === true && entry.line.goalsAgainst === 0)).length,
    };
  }

  /**
   * Games the player actually played this season.
   *
   * @param {FakePlayer} player The player.
   * @param {number} gameType 2 or 3.
   * @returns {FakeLogEntry[]} The games.
   */
  private static played(
    player: FakePlayer,
    gameType: number,
  ): FakeLogEntry[] {
    if (!player.team) {
      return [];
    }

    return FakeLeague.games().filter((game: FakeGame): boolean => (game.gameType === gameType && (game.away === player.team || game.home === player.team)))
      .flatMap((game: FakeGame): FakeLogEntry[] => {
        const line = FakeLeague.result(game)?.lines.get(player.id);
        if (!line || line.toi === 0) {
          return [];
        }

        const home = game.home === player.team;

        return [
          {
            gameId: game.id,
            gameDate: game.date,
            gameTypeId: game.gameType,
            teamAbbrev: player.team!,
            opponentAbbrev: home ? game.away : game.home,
            homeRoadFlag: home ? 'H' : 'R',
            line,
          },
        ];
      });
  }

  /**
   * An invented log for a past season.
   *
   * @param {FakePlayer} player The player.
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @returns {FakeLogEntry[]} The games.
   */
  private static invented(
    player: FakePlayer,
    season: number,
    gameType: number,
  ): FakeLogEntry[] {
    if (!FakeStats.seasons(player).includes(season)) {
      return [];
    }

    const random = new FakeRandom(
      'log',
      player.id,
      season,
      gameType,
    );
    const team = player.team ?? player.retired!.team;
    const opponents = FakeLeague.teams().filter((candidate: { abbrev: string }): boolean => (candidate.abbrev !== team))
      .map((candidate: { abbrev: string }): string => (candidate.abbrev));
    const start = Math.floor(season / 10000);
    const goalie = player.position === 'G';
    const count = gameType === 2 ? random.int(
      goalie ? 30 : 55,
      goalie ? 60 : 82,
    ) : (random.chance(0.5) ? random.int(
      4,
      20,
    ) : 0);
    const first = gameType === 2 ? `${start}-10-08` : `${start + 1}-04-20`;

    return Array.from(
      {
        length: count,
      },
      (_: unknown, index: number): FakeLogEntry => {
        const home = index % 2 === 0;
        const goals = goalie ? 0 : random.pick([0, 0, 0, 0, 0, 0, 1, 1, 2]);
        const shotsAgainst = random.int(
          22,
          38,
        );
        const goalsAgainst = random.pick([0, 1, 2, 2, 3, 3, 4, 5]);

        return {
          gameId: (start * 1_000_000) + (gameType * 10_000) + index + 1,
          gameDate: FakeLeague.addDays(
            first,
            index * 2,
          ),
          gameTypeId: gameType,
          teamAbbrev: team,
          opponentAbbrev: random.pick(opponents),
          homeRoadFlag: home ? 'H' : 'R',
          line: {
            playerId: player.id,
            team,
            goals,
            assists: goalie ? 0 : random.pick([0, 0, 0, 0, 1, 1, 2]),
            powerPlayGoals: goals && random.chance(0.25) ? 1 : 0,
            powerPlayPoints: goals && random.chance(0.4) ? 1 : 0,
            shorthandedGoals: 0,
            gameWinningGoals: goals && random.chance(0.2) ? 1 : 0,
            otGoals: 0,
            plusMinus: goalie ? 0 : random.int(
              -2,
              2,
            ),
            pim: random.pick([0, 0, 0, 0, 2]),
            shots: goalie ? 0 : goals + random.int(
              0,
              4,
            ),
            hits: goalie ? 0 : random.int(
              0,
              4,
            ),
            blockedShots: goalie ? 0 : random.int(
              0,
              2,
            ),
            giveaways: goalie ? 0 : random.int(
              0,
              2,
            ),
            takeaways: goalie ? 0 : random.int(
              0,
              2,
            ),
            faceoffPct: player.position === 'C' ? random.int(
              35,
              65,
            ) / 100 : undefined,
            toi: goalie ? 3600 : random.int(
              player.position === 'D' ? 1080 : 720,
              player.position === 'D' ? 1560 : 1260,
            ),
            shifts: goalie ? 1 : random.int(
              14,
              28,
            ),
            starter: goalie ? true : undefined,
            shotsAgainst: goalie ? shotsAgainst : undefined,
            goalsAgainst: goalie ? goalsAgainst : undefined,
            decision: goalie ? random.pick(['W', 'W', 'L', 'O'] as const) : undefined,
          },
        };
      },
    );
  }
}
