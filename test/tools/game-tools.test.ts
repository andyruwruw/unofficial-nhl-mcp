// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { TestServer } from '../support/test-server';

describe(
  'get_schedule',
  (): void => {
    it(
      'returns the requested span of days',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_schedule',
          {
            date: '2026-12-08',
            days: 2,
          },
        );
        const days = output.days as { date: string, games: unknown[] }[];

        expect(output.startDate).toBe('2026-12-08');
        expect(output.endDate).toBe('2026-12-09');
        expect(days.map((day: { date: string }): string => (day.date))).toEqual([
          '2026-12-08',
          '2026-12-09',
        ]);
        expect(days[0]!.games.length).toBeGreaterThan(0);
      },
    );
  },
);

describe(
  'get_game',
  (): void => {
    it(
      'summarizes a final game by ID',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_game',
          {
            gameId: 2026020497,
          },
        );

        expect(output).toMatchSnapshot();
      },
    );

    it(
      'finds a game by team and date and adds the boxscore',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_game',
          {
            team: 'Golden Knights',
            date: '2026-12-08',
            detail: 'boxscore',
          },
        );
        const players = output.players as { away: { skaters: unknown[], goalies: { decision?: string }[] } };

        expect((output.game as { gameId: number }).gameId).toBe(2026020497);
        expect(players.away.skaters.length).toBeGreaterThan(15);
        expect(players.away.goalies.some((goalie: { decision?: string }): boolean => (goalie.decision === 'W'))).toBe(true);
        expect(output).not.toHaveProperty('plays');
      },
    );

    it(
      'adds trimmed play-by-play with player names',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_game',
          {
            gameId: 2026020497,
            detail: 'plays',
          },
        );
        const plays = output.plays as { type: string, players: Record<string, string> }[];
        const goal = plays.find((play: { type: string }): boolean => (play.type === 'goal'));

        expect(plays.some((play: { type: string }): boolean => (play.type === 'faceoff'))).toBe(false);
        expect(goal?.players.scoring).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
      },
    );

    it(
      'suggests the nearest games when the team did not play',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_game',
          {
            team: 'TOR',
            date: '2026-12-09',
          },
        )).toMatch(/TOR has no game on 2026-12-09\. Nearest TOR games: 2026-12-\d\d .*gameId/);
      },
    );

    it(
      'asks for a game ID or team',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_game',
          {},
        )).toMatch(/Pass either gameId, or team/);
      },
    );

  },
);
