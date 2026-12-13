// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { TestServer } from '../support/test-server';

/**
 * A game as returned by the tools.
 */
interface ListedGame {
  /**
   * Game date.
   */
  date: string;

  /**
   * Simplified state.
   */
  state: string;
}

describe(
  'get_team_roster',
  (): void => {
    it(
      'groups the roster by position',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_team_roster',
          {
            team: 'Leafs',
            season: '2026-27',
          },
        );

        expect(output.team).toBe('TOR');
        expect(output.season).toBe('2026-27');
        expect((output.goalies as unknown[]).length).toBeGreaterThan(0);
        expect((output.forwards as { position: string }[]).every((player: { position: string }): boolean => (player.position !== 'D' && player.position !== 'G'))).toBe(true);
      },
    );
  },
);

describe(
  'get_team_schedule',
  (): void => {
    it(
      'lists upcoming games from today',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_team_schedule',
          {
            team: 'TOR',
            season: '2026-27',
            limit: 3,
          },
        );
        const games = output.games as ListedGame[];

        expect(games).toHaveLength(3);
        expect(games.every((game: ListedGame): boolean => (game.state !== 'final'))).toBe(true);
      },
    );

    it(
      'lists recent results newest first with a record',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_team_schedule',
          {
            team: 'TOR',
            season: '2026-27',
            view: 'recent',
            limit: 10,
          },
        );
        const games = output.games as ListedGame[];

        expect(games).toHaveLength(10);
        expect(games[0]!.date > games[9]!.date).toBe(true);
        expect(output.recordInGamesShown).toMatch(/^\d+-\d+-\d+$/);
      },
    );

    it(
      'lists one month',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_team_schedule',
          {
            team: 'TOR',
            view: 'month',
            month: '2026-12',
          },
        );

        expect((output.games as ListedGame[]).every((game: ListedGame): boolean => (game.date.startsWith('2026-12')))).toBe(true);
      },
    );
  },
);

describe(
  'get_team_stats',
  (): void => {
    it(
      'sorts skaters by points',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_team_stats',
          {
            team: 'Toronto',
            season: '2025-26',
          },
        );
        const skaters = output.skaters as { points: number }[];

        expect(skaters[0]!.points).toBeGreaterThanOrEqual(skaters[1]!.points);
        expect(skaters[0]).toMatchSnapshot();
      },
    );
  },
);
