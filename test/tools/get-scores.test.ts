// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { TestServer } from '../support/test-server';

describe(
  'get_scores',
  (): void => {
    it(
      'returns trimmed games for a date',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_scores',
          {
            date: '2026-12-08',
          },
        );

        expect(output).toMatchSnapshot();
      },
    );

    it(
      'resolves relative dates in the requested time zone',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_scores',
          {
            date: 'yesterday',
            timezone: 'America/Los_Angeles',
            team: 'MTL',
          },
          {
            now: new Date('2026-12-10T07:00:00Z'),
          },
        );

        expect(output.date).toBe('2026-12-08');
        expect(output.timezone).toBe('America/Los_Angeles');
        expect(output.games).toEqual([
          expect.objectContaining({
            startTime: {
              utc: '2026-12-09T00:00:00Z',
              local: '2026-12-08T16:00:00-08:00',
              timezone: 'America/Los_Angeles',
            },
          }),
        ]);
      },
    );

    it(
      'reports period and clock for a game in progress',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_scores',
          {
            date: '2026-12-08',
            team: 'MTL',
          },
          {
            transform: (url: string, body: unknown): unknown => {
              if (!url.includes('/score/')) {
                return body;
              }

              const score = body as { games: Record<string, unknown>[] };

              for (const game of score.games) {
                game.gameState = 'LIVE';
                game.periodDescriptor = {
                  number: 2,
                  periodType: 'REG',
                };
                game.clock = {
                  timeRemaining: '07:41',
                  running: true,
                  inIntermission: false,
                };
              }

              return score;
            },
          },
        );

        expect(output.games).toEqual([
          expect.objectContaining({
            state: 'live',
            period: '2nd',
            clock: '07:41',
          }),
        ]);
        expect((output.games as Record<string, unknown>[])[0]).not.toHaveProperty('endedIn');
      },
    );

    it(
      'rejects a malformed date with guidance',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_scores',
          {
            date: '12/08/2026',
          },
        )).toMatch(/Use YYYY-MM-DD/);
      },
    );

    it(
      'rejects an unknown team with guidance',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_scores',
          {
            date: '2026-12-08',
            team: 'Springfield Isotopes',
          },
        )).toMatch(/No NHL team matches/);
      },
    );
  },
);
