// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { GetBettingOddsTool } from '../../src/tools/get-betting-odds-tool';
import { FakeLeague } from '../support/fake-nhl/fake-league';
import { TestServer } from '../support/test-server';

// Types
import type { FakeGame } from '../support/fake-nhl/fake-league';

/**
 * Notes attached to a tool output.
 *
 * @param {Record<string, unknown>} output Tool output.
 * @returns {string} Every note joined, or an empty string.
 */
const notes = (output: Record<string, unknown>): string => (((output.notes as string[] | undefined) ?? []).join(' '));

describe(
  'get_player_tracking',
  (): void => {
    it(
      'summarizes skater tracking with percentiles',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_player_tracking',
          {
            player: 'Alex Mercer',
          },
        );
        const ranges = (output.shotsByRange as { range: string }[]).map((range: { range: string }): string => (range.range));

        expect((output.skating as { topSpeedMph: { value: number, percentile: number } }).topSpeedMph.value).toBeGreaterThan(19);
        expect(ranges).toEqual([
          'all',
          'highDanger',
          'longRange',
          'midRange',
        ]);
        expect(output.topShotAreas).toHaveLength(6);
      },
    );

    it(
      'summarizes goalie tracking',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_player_tracking',
          {
            player: 'Viktor Hallberg',
          },
        );

        expect(Object.keys(output.goalie as object)).toContain('goalsAgainstAvg');
        expect(output.savesByRange).toHaveLength(4);
        expect(output).not.toHaveProperty('skating');
      },
    );

    it(
      'rejects seasons before tracking began',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_player_tracking',
          {
            player: 'Alex Mercer',
            season: '2019-20',
          },
        )).toMatch(/starts in 2021-22/);
      },
    );

    it(
      'says when Edge has nothing for the game type',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_player_tracking',
          {
            player: 'Alex Mercer',
            gameType: 'playoffs',
          },
        )).toMatch(/NHL Edge has no playoff tracking for Alex Mercer in 2026-27/);
      },
    );
  },
);

describe(
  'get_betting_odds',
  (): void => {
    it(
      'converts American odds to implied probabilities',
      (): void => {
        expect(GetBettingOddsTool.implied(-150)).toBe(0.6);
        expect(GetBettingOddsTool.implied(150)).toBe(0.4);
      },
    );

    it(
      'groups a team\'s markets',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_betting_odds',
          {
            team: 'Leafs',
          },
        );
        const [game] = output.games as { started: boolean, away: { team: string, moneyline: { odds: number }, puckLines: { line: number }[] }, regulationDraw?: unknown, totals: { side: string }[] }[];

        expect(output.sportsbook).toBe('Fake Sportsbook US');
        expect(game!.away.team).toBe('TOR');
        expect(game!.started).toBe(false);
        expect(game!.away.puckLines[0]!.line).toBe(1.5);
        expect(game!.regulationDraw).toBeDefined();
        expect(game!.totals.map((total: { side: string }): string => (total.side))).toEqual([
          'over',
          'under',
        ]);
      },
    );

    it(
      'notes when a team has no odds',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_betting_odds',
          {
            team: 'Flames',
          },
        );

        expect(output.games).toEqual([]);
        expect(notes(output)).toMatch(/no odds for an upcoming CGY game/);
      },
    );

    it(
      'leaves out finished games',
      async (): Promise<void> => {
        const yesterday = FakeLeague.games().filter((game: { date: string }): boolean => (game.date === FakeLeague.addDays(
          FakeLeague.TODAY,
          -1,
        )));
        const output = await TestServer.call(
          'get_betting_odds',
          {},
        );
        const ids = (output.games as { gameId: number }[]).map((game: { gameId: number }): number => (game.gameId));

        expect(yesterday.length).toBeGreaterThan(0);
        expect(ids).not.toContain(yesterday[0]!.id);
        expect(notes(output)).toMatch(new RegExp(`Left out ${yesterday.length} finished`));
      },
    );
  },
);

describe(
  'get_league_leaders',
  (): void => {
    it(
      'lists every category, best first',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_league_leaders',
          {
            limit: 3,
          },
        );
        const skaters = output.skaters as Record<string, { value: number | string }[]>;
        const points = skaters.points!.map((row: { value: number | string }): number => (row.value as number));

        expect(points).toEqual([...points].sort((a: number, b: number): number => (b - a)));
        expect(skaters.timeOnIcePerGame![0]!.value).toMatch(/^\d+:\d{2}$/);
        expect(Object.keys(output.goalies as object)).toContain('savePct');
      },
    );
  },
);

describe(
  'get_game_shifts',
  (): void => {
    it(
      'pairs each skater with the linemates they share the most ice with',
      async (): Promise<void> => {
        const game = FakeLeague.game(2026020497)!;
        const result = FakeLeague.result(game)!;
        const line = result.dressed.away.slice(
          0,
          3,
        ).map((id: number): string => (`${FakeLeague.player(id)!.first} ${FakeLeague.player(id)!.last}`));
        const output = await TestServer.call(
          'get_game_shifts',
          {
            gameId: 2026020497,
          },
        );
        const players = output.players as { name: string, team: string, position?: string, timeOnIce: string, linemates?: { name: string }[] }[];
        const first = players.find((player: { name: string }): boolean => (player.name === line[0]))!;

        expect(new Set(players.map((player: { team: string }): string => (player.team)))).toEqual(new Set([
          'VGK',
          'BOS',
        ]));
        expect(first.linemates!.slice(
          0,
          2,
        ).map((mate: { name: string }): string => (mate.name))
          .sort()).toEqual(line.slice(1).sort());
        expect(players.find((player: { position?: string }): boolean => (player.position === 'G'))!.timeOnIce).toBe('60:00');
        expect(players.filter((player: { position?: string }): boolean => (player.position === 'D'))
          .flatMap((player: { linemates?: { name: string }[] }): string[] => (player.linemates!.map((mate: { name: string }): string => (mate.name))))
          .every((name: string): boolean => (players.find((player: { name: string }): boolean => (player.name === name))!.position === 'D'))).toBe(true);
      },
    );

    it(
      'notes a game that has not started',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_game_shifts',
          {
            team: 'Leafs',
            date: '2026-12-12',
          },
        );

        expect(output.players).toEqual([]);
        expect(notes(output)).toMatch(/hasn't started/);
      },
    );
  },
);

describe(
  'records tools',
  (): void => {
    it(
      'maps a former team to its franchise and cleans the history lists',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_franchise_history',
          {
            team: 'Hartford Whalers',
            leaders: 4,
          },
        );
        const captains = output.captains as string[];

        expect(output.team).toBe('CAR');
        expect((output.names as { abbrev: string }[]).map((name: { abbrev: string }): string => (name.abbrev))).toEqual([
          'HFD',
          'CAR',
        ]);
        expect(captains[0]).toMatch(/^\w+ Captain1: Oct\. 1, 2022 - Present$/);
        expect(output.topScorers).toHaveLength(4);
        expect(output.topGoalies).toHaveLength(2);
      },
    );

    it(
      'finds a trophy by nickname',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_awards',
          {
            trophy: 'scoring title',
            season: '2025-26',
          },
        );

        expect((output.trophy as { name: string }).name).toBe('Art Ross Trophy');
        expect(output.results).toEqual([
          expect.objectContaining({
            name: 'Alex Mercer',
            team: 'EDM',
            status: 'winner',
          }),
        ]);
      },
    );

    it(
      'lists one team per season for team trophies',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_awards',
          {
            trophy: 'Stanley Cup',
            limit: 3,
          },
        );
        const seasons = (output.results as { season: string, name?: string }[]).map((result: { season: string }): string => (result.season));

        expect(seasons).toEqual([
          '2025-26',
          '2024-25',
          '2023-24',
        ]);
        expect((output.results as { name?: string }[]).every((result: { name?: string }): boolean => (result.name === undefined))).toBe(true);
      },
    );

    it(
      'lists a player\'s awards',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_awards',
          {
            player: 'Alex Mercer',
          },
        );

        expect(output.results).toContainEqual(expect.objectContaining({
          trophy: 'Art Ross Trophy',
          season: '2025-26',
        }));
      },
    );

    it(
      'needs a trophy or player, and explains an unknown trophy',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_awards',
          {},
        )).toMatch(/Pass a trophy/);
        expect(await TestServer.callError(
          'get_awards',
          {
            trophy: 'Golden Puck',
          },
        )).toMatch(/No NHL award matches "Golden Puck"\. Awards: Stanley Cup/);
      },
    );
  },
);

describe(
  'ESPN tools',
  (): void => {
    it(
      'maps ESPN team names and keeps details out of the full report',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_injuries',
          {},
        );
        const injuries = output.injuries as { player: string, team: string, details?: string }[];

        expect(injuries.map((injury: { team: string }): string => (injury.team))).toEqual([
          'NYR',
          'NJD',
        ]);
        expect(injuries.every((injury: { details?: string, summary?: string }): boolean => (injury.details === undefined && injury.summary === undefined))).toBe(true);
      },
    );

    it(
      'filters by team and status, with details',
      async (): Promise<void> => {
        const rangers = await TestServer.call(
          'get_injuries',
          {
            team: 'Rangers',
          },
        );
        const dayToDay = await TestServer.call(
          'get_injuries',
          {
            status: 'day-to-day',
          },
        );

        expect(rangers.injuries).toEqual([
          expect.objectContaining({
            player: 'Viktor Hallberg',
            status: 'Injured Reserve',
            expectedReturn: '2027-01-15',
            details: expect.stringMatching(/More details/),
          }),
        ]);
        expect((dayToDay.injuries as { player: string }[]).map((injury: { player: string }): string => (injury.player))).toEqual(['Owen Brennan']);
      },
    );

    it(
      'shows the injury on the player profile',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_player',
          {
            player: 'Viktor Hallberg',
          },
        );

        expect(output.injury).toMatchObject({
          status: 'Injured Reserve',
          injury: 'Lower Body',
        });
        expect(notes(output)).toMatch(/ESPN lists the player as Injured Reserve \(Lower Body\)/);
      },
    );

    it(
      'lists a team\'s news without video posts or leading dashes',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_news',
          {
            team: 'Leafs',
            limit: 3,
          },
        );
        const articles = output.articles as { type: string, description: string, teams: string[] }[];

        expect(articles).toHaveLength(3);
        expect(articles.every((article: { type: string, teams: string[] }): boolean => (article.type === 'Recap' && article.teams.includes('Toronto Maple Leafs')))).toBe(true);
        expect(articles[0]!.description).toMatch(/^The /);
      },
    );

    it(
      'includes video posts when asked',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_news',
          {
            limit: 4,
            includeVideo: true,
          },
        );

        expect((output.articles as { type: string }[]).some((article: { type: string }): boolean => (article.type === 'Media'))).toBe(true);
      },
    );
  },
);

describe(
  'get_advanced_stats',
  (): void => {
    it(
      'ranks teams by 5-on-5 expected goals share, with credit',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_advanced_stats',
          {
            category: 'team',
            situation: '5on5',
          },
        );
        const shares = (output.rows as { stats: { xGoalsPct: number } }[]).map((row: { stats: { xGoalsPct: number } }): number => (row.stats.xGoalsPct));

        expect(output.source).toBe('Data from MoneyPuck.com');
        expect(output.totalMatching).toBe(32);
        expect(shares).toEqual([...shares].sort((a: number, b: number): number => (b - a)));
      },
    );

    it(
      'lists a team\'s lines and the lines a player is on',
      async (): Promise<void> => {
        const lines = await TestServer.call(
          'get_advanced_stats',
          {
            category: 'line',
            team: 'TOR',
          },
        );
        const rows = lines.rows as { name: string, team: string, position: string }[];
        const game = FakeLeague.games().filter((candidate: FakeGame): boolean => (candidate.gameType === 2 && FakeLeague.isFinal(candidate) && (candidate.away === 'TOR' || candidate.home === 'TOR')))
          .at(-1)!;
        const firstLine = FakeLeague.result(game)!.dressed[game.away === 'TOR' ? 'away' : 'home'].slice(
          0,
          3,
        );
        const mine = await Promise.all(firstLine.map(async (id: number): Promise<{ name: string, team: string }[]> => {
          const output = await TestServer.call(
            'get_advanced_stats',
            {
              category: 'line',
              player: String(id),
            },
          );

          return output.rows as { name: string, team: string }[];
        }));

        expect(rows).toHaveLength(7);
        expect(rows.filter((row: { position: string }): boolean => (row.position === 'pairing'))).toHaveLength(3);
        expect(notes(lines)).toMatch(/5-on-5 only/);
        expect(mine.every((found: { name: string, team: string }[]): boolean => (found.some((row: { name: string, team: string }): boolean => (row.name === rows[0]!.name && row.team === 'TOR'))))).toBe(true);
      },
    );

    it(
      'finds one skater\'s row',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_advanced_stats',
          {
            category: 'skater',
            player: 'Alex Mercer',
          },
        );

        expect(output.rows).toEqual([
          expect.objectContaining({
            playerId: 8990001,
            name: 'Alex Mercer',
            stats: expect.objectContaining({
              xGoals: expect.any(Number),
            }),
          }),
        ]);
      },
    );

    it(
      'rejects an unknown metric and missing playoff data',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_advanced_stats',
          {
            category: 'goalie',
            sort: 'hits',
          },
        )).toMatch(/Unknown goalie metric "hits"/);
        expect(await TestServer.callError(
          'get_advanced_stats',
          {
            category: 'skater',
            gameType: 'playoffs',
          },
        )).toMatch(/MoneyPuck has no playoffs skater data for 2026-27/);
      },
    );
  },
);

describe(
  'broadcasts',
  (): void => {
    it(
      'lists networks on game listings',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_scores',
          {
            date: '2026-12-08',
            team: 'Leafs',
          },
        );

        expect((output.games as { broadcasts: string[] }[])[0]!.broadcasts).toEqual([
          'FAKE1 (US, national)',
          'ANATV (CA, home)',
        ]);
      },
    );
  },
);
