// Local Imports
import { FakeRandom } from './fake-random';
import { FakeLeague } from './fake-league';

// Types
import type { FakeGoal } from './fake-league';

/**
 * Builds stats API shift charts for fake games: forwards rotate through four lines of three and defense through three pairs, so linemates are predictable.
 */
export class FakeShifts {
  /**
   * Shift chart row type for a shift.
   */
  static readonly SHIFT = 517;

  /**
   * Shift chart row type for a goal marker.
   */
  static readonly GOAL = 505;

  /**
   * Seconds in a regulation period.
   */
  private static readonly PERIOD = 1200;

  /**
   * Every shift in a game, plus goal markers. Empty for games not yet played.
   *
   * @param {number} gameId Game ID.
   * @returns {Record<string, unknown>[]} Shift chart rows.
   */
  static chart(gameId: number): Record<string, unknown>[] {
    const game = FakeLeague.game(gameId);
    const result = game ? FakeLeague.result(game) : undefined;
    if (!game || !result) {
      return [];
    }

    const random = new FakeRandom(
      'shifts',
      gameId,
    );
    const rows: Record<string, unknown>[] = [];
    const add = (playerId: number, period: number, start: number, end: number, typeCode: number): void => {
      const player = FakeLeague.player(playerId)!;
      const team = FakeLeague.team(player.team!)!;

      rows.push({
        id: rows.length + 1,
        gameId,
        playerId,
        firstName: player.first,
        lastName: player.last,
        teamAbbrev: team.abbrev,
        teamId: team.id,
        teamName: team.name,
        period,
        startTime: FakeShifts.clock(start),
        endTime: FakeShifts.clock(end),
        duration: typeCode === FakeShifts.SHIFT ? FakeShifts.clock(end - start) : null,
        typeCode,
      });
    };

    for (const side of ['away', 'home'] as const) {
      const lineup = result.dressed[side];
      const lines = [0, 3, 6, 9].map((start: number): number[] => (lineup.slice(
        start,
        start + 3,
      )));
      const pairs = [12, 14, 16].map((start: number): number[] => (lineup.slice(
        start,
        start + 2,
      )));

      for (let period = 1; period <= 3; period++) {
        for (const [groups, shortest, longest] of [[lines, 35, 55], [pairs, 40, 60]] as const) {
          let clock = 0;
          let turn = 0;

          while (clock < FakeShifts.PERIOD) {
            const end = Math.min(
              FakeShifts.PERIOD,
              clock + random.int(
                shortest,
                longest,
              ),
            );

            for (const playerId of groups[turn % groups.length]!) {
              add(
                playerId,
                period,
                clock,
                end,
                FakeShifts.SHIFT,
              );
            }

            clock = end;
            turn++;
          }
        }

        add(
          lineup[18]!,
          period,
          0,
          FakeShifts.PERIOD,
          FakeShifts.SHIFT,
        );
      }
    }

    for (const goal of result.goals.filter((candidate: FakeGoal): boolean => (candidate.period <= 3))) {
      const seconds = FakeShifts.seconds(goal.time);

      add(
        goal.scorer,
        goal.period,
        seconds,
        seconds,
        FakeShifts.GOAL,
      );
    }

    return rows;
  }

  /**
   * Seconds as mm:ss.
   *
   * @param {number} seconds Seconds.
   * @returns {string} The time.
   */
  private static clock(seconds: number): string {
    return `${String(Math.floor(seconds / 60)).padStart(
      2,
      '0',
    )}:${String(seconds % 60).padStart(
      2,
      '0',
    )}`;
  }

  /**
   * Parses mm:ss.
   *
   * @param {string} time Time.
   * @returns {number} Seconds.
   */
  private static seconds(time: string): number {
    const [minutes, seconds] = time.split(':').map(Number);

    return ((minutes ?? 0) * 60) + (seconds ?? 0);
  }
}
