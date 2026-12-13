// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { RawRequestTool } from '../../src/tools/raw-request-tool';
import { TestServer } from '../support/test-server';

/**
 * A leaderboard row as returned by the tool.
 */
interface Leader {
  /**
   * Rank.
   */
  rank: number;

  /**
   * Name.
   */
  name: string;

  /**
   * Team.
   */
  team?: string;

  /**
   * Position.
   */
  position?: string;

  /**
   * Ranked value.
   */
  value: number | string;
}

describe(
  'get_stat_leaders',
  (): void => {
    it(
      'ranks skaters by points',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_stat_leaders',
          {
            category: 'skater',
            stat: 'points',
            season: '2025-26',
            limit: 3,
          },
        );

        expect(output.leaders).toMatchSnapshot();
      },
    );

    it(
      'filters defensemen by ice time with m:ss values',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_stat_leaders',
          {
            category: 'skater',
            stat: 'timeOnIcePerGame',
            position: 'D',
            season: '2025-26',
            limit: 5,
          },
        );
        const leaders = output.leaders as Leader[];

        expect(output.minGames).toBe(10);
        expect(leaders.every((leader: Leader): boolean => (leader.position === 'D'))).toBe(true);
        expect(leaders[0]!.value).toMatch(/^\d{2}:\d{2}$/);
      },
    );

    it(
      'ranks goalies by goals against average, lowest first',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_stat_leaders',
          {
            category: 'goalie',
            stat: 'goalsAgainstAverage',
            season: '2025-26',
            minGames: 30,
            limit: 3,
          },
        );
        const values = (output.leaders as Leader[]).map((leader: Leader): number => (leader.value as number));

        expect(values).toEqual([...values].sort((a: number, b: number): number => (a - b)));
      },
    );

    it(
      'filters players by team',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_stat_leaders',
          {
            category: 'skater',
            stat: 'goals',
            team: 'Leafs',
            season: '2025-26',
            limit: 3,
          },
        );

        expect((output.leaders as Leader[]).every((leader: Leader): boolean => (leader.team!.includes('TOR')))).toBe(true);
      },
    );

    it(
      'ranks teams with abbreviations',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_stat_leaders',
          {
            category: 'team',
            stat: 'powerPlayPct',
            season: '2025-26',
            limit: 3,
          },
        );

        expect((output.leaders as Leader[])[0]!.team).toMatch(/^[A-Z]{3}$/);
      },
    );

    it(
      'rejects a stat from another category',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_stat_leaders',
          {
            category: 'goalie',
            stat: 'hits',
          },
        )).toMatch(/Unknown goalie stat "hits"\. Use one of: wins, savePct/);
      },
    );
  },
);

describe(
  'get_draft',
  (): void => {
    it(
      'lists first-round picks',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_draft',
          {
            year: 2026,
            limit: 3,
          },
        );

        expect(output.picks).toMatchSnapshot();
      },
    );

    it(
      'filters picks by team, including forfeited picks',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_draft',
          {
            year: 2026,
            team: 'VGK',
            limit: 50,
          },
        );

        expect((output.picks as { team: string }[]).every((pick: { team: string }): boolean => (pick.team === 'VGK'))).toBe(true);
      },
    );

    it(
      'covers every round of the latest draft when no year is given',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_draft',
          {
            team: 'TOR',
            limit: 50,
          },
        );

        expect(output.year).toBe(2026);
        expect((output.picks as { round: number }[]).some((pick: { round: number }): boolean => (pick.round > 1))).toBe(true);
      },
    );

    it(
      'says when the limit cuts the picks short',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_draft',
          {
            year: 2026,
          },
        );

        expect(output.picks).toHaveLength(32);
        expect((output.notes as string[]).join(' ')).toMatch(/Showing 32 of \d+ picks/);
      },
    );

    it(
      'lists prospect rankings',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_draft',
          {
            view: 'rankings',
            year: 2026,
            limit: 2,
          },
        );

        expect((output.rankings as { rank: number }[])[0]!.rank).toBe(1);
      },
    );
  },
);

describe(
  'raw_request',
  (): void => {
    it(
      'returns an allowed endpoint unmodified',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'raw_request',
          {
            url: 'https://api-web.nhle.com/v1/season',
          },
        );

        expect(Array.isArray(output.data)).toBe(true);
      },
    );

    it(
      'rejects oversized responses',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'raw_request',
          {
            url: 'https://api-web.nhle.com/v1/season',
          },
          {
            transform: (): unknown => ([
              'x'.repeat(250_000),
            ]),
          },
        )).toMatch(/250 KB, over the 200 KB limit/);
      },
    );

    it(
      'rejects other hosts, schemes, ports and credentials',
      (): void => {
        for (const url of [
          'https://example.com/v1/season',
          'http://api-web.nhle.com/v1/season',
          'https://api-web.nhle.com:8443/v1/season',
          'https://user:pass@api-web.nhle.com/v1/season',
          'https://api-web.nhle.com.evil.com/v1/season',
          'file:///etc/passwd',
          'not a url',
        ]) {
          expect((): string => (RawRequestTool.validate(url)), url).toThrow();
        }

        expect(RawRequestTool.validate('https://api.nhle.com/stats/rest/en/team#x')).toBe('https://api.nhle.com/stats/rest/en/team');
        expect(RawRequestTool.validate('https://records.nhl.com/site/api/trophy')).toBe('https://records.nhl.com/site/api/trophy');
      },
    );
  },
);
