// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { TestServer } from '../support/test-server';

describe(
  'search_players',
  (): void => {
    it(
      'lists active players first',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'search_players',
          {
            query: 'mercer',
          },
        );
        const players = output.players as { name: string, active: boolean }[];

        expect(players[0]).toMatchObject({
          name: 'Alex Mercer',
          active: true,
        });
      },
    );
  },
);

describe(
  'get_player',
  (): void => {
    it(
      'returns a skater profile by name',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_player',
          {
            player: 'Alex Mercer',
          },
        );

        expect(output).toMatchObject({
          playerId: 8990001,
          position: 'C',
          height: '6\'2"',
          draft: '2015 EDM, round 1, pick 1 (1st overall)',
        });
        expect(output).not.toHaveProperty('seasons');
        expect((output.lastFiveGames as unknown[]).length).toBe(5);
      },
    );

    it(
      'returns goalie stats and NHL season history',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_player',
          {
            player: '8990002',
            seasonHistory: 'nhl',
          },
        );
        const seasons = output.seasons as { league: string, savePct?: number }[];

        expect(output.position).toBe('G');
        expect((output.career as { regularSeason: { savePct?: number } }).regularSeason.savePct).toBeGreaterThan(0.8);
        expect(seasons.every((season: { league: string }): boolean => (season.league === 'NHL'))).toBe(true);
      },
    );

    it(
      'asks to disambiguate shared names',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_player',
          {
            player: 'Brennan',
          },
        )).toMatch(/matches more than one player/);
      },
    );
  },
);

describe(
  'get_player_game_log',
  (): void => {
    it(
      'returns the most recent games first',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_player_game_log',
          {
            player: 'mercer',
            season: '2025-26',
            last: 3,
          },
        );
        const games = output.games as { date: string }[];

        expect(output.name).toBe('Alex Mercer');
        expect(output.gamesShown).toBe(3);
        expect(games[0]!.date > games[2]!.date).toBe(true);
        expect(games[0]).toMatchSnapshot();
      },
    );
  },
);
