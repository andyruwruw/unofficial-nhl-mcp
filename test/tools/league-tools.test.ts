// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { TestServer } from '../support/test-server';

/**
 * A standings group as returned by the tool.
 */
interface Group {
  /**
   * Group name.
   */
  name: string;

  /**
   * Rows.
   */
  teams: {
    abbrev: string;
    rank: number;
    wildcardSlot?: string;
  }[];
}

describe(
  'get_standings',
  (): void => {
    it(
      'groups by division by default',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_standings',
          {
            date: '2026-12-08',
          },
        );
        const groups = output.groups as Group[];

        expect(groups.map((group: Group): string => (group.name))).toEqual([
          'Atlantic',
          'Central',
          'Metropolitan',
          'Pacific',
        ]);
        expect(groups.flatMap((group: Group): Group['teams'] => (group.teams))).toHaveLength(32);
        expect(groups[0]!.teams[0]).toMatchSnapshot();
      },
    );

    it(
      'builds the wildcard picture for one conference',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_standings',
          {
            date: '2026-12-08',
            view: 'wildcard',
            group: 'east',
          },
        );
        const groups = output.groups as Group[];
        const slots = groups[0]!.teams.map((team: Group['teams'][number]): string | undefined => (team.wildcardSlot));

        expect(groups).toHaveLength(1);
        expect(groups[0]!.name).toBe('Eastern');
        expect(slots.slice(
          0,
          8,
        )).toEqual([
          'Atlantic 1',
          'Atlantic 2',
          'Atlantic 3',
          'Metropolitan 1',
          'Metropolitan 2',
          'Metropolitan 3',
          'WC1',
          'WC2',
        ]);
        expect(slots.at(-1)).toBe('out');
      },
    );

    it(
      'rejects an unknown group',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_standings',
          {
            date: '2026-12-08',
            group: 'Smythe',
          },
        )).toMatch(/No group named "Smythe"/);
      },
    );
  },
);

describe(
  'get_playoff_bracket',
  (): void => {
    it(
      'returns every series with status, and one series\' games',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_playoff_bracket',
          {
            season: '2024-25',
            series: 'a',
          },
        );
        const series = output.series as { letter: string, status: string, winner?: string }[];

        expect(series).toHaveLength(15);
        expect(series[0]).toMatchSnapshot();
        expect(series.at(-1)!.status).toMatch(/wins 4-\d/);
        expect((output.games as unknown[]).length).toBeGreaterThanOrEqual(4);
      },
    );
  },
);
