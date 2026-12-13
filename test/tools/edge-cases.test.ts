// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { TestServer } from '../support/test-server';

/**
 * Notes attached to a tool output.
 *
 * @param {Record<string, unknown>} output Tool output.
 * @returns {string} Every note joined, or an empty string.
 */
const notes = (output: Record<string, unknown>): string => (((output.notes as string[] | undefined) ?? []).join(' '));

describe(
  'input validation',
  (): void => {
    it(
      'rejects unknown fields instead of ignoring them',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_scores',
          {
            date: '2026-12-08',
            tem: 'TOR',
          },
        )).toMatch(/tem/);
      },
    );
  },
);

describe(
  'get_scores edge cases',
  (): void => {
    it(
      'notes when the team did not play that day',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_scores',
          {
            date: '2026-12-09',
            team: 'Leafs',
          },
        );

        expect(output.games).toEqual([]);
        expect(notes(output)).toMatch(/TOR didn't play on 2026-12-09/);
      },
    );
  },
);

describe(
  'get_game edge cases',
  (): void => {
    it(
      'lists the play types in the game when a requested one has none',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_game',
          {
            gameId: 2026020497,
            detail: 'plays',
            playTypes: ['penaltty'],
          },
        );

        expect(output.plays).toEqual([]);
        expect(notes(output)).toMatch(/No plays of type penaltty in this game\. Types in it: .*goal/);
      },
    );

    it(
      'rejects a malformed game ID',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_game',
          {
            gameId: 1,
          },
        )).toMatch(/not an NHL game ID/);
      },
    );

    it(
      'explains a well-formed game ID that does not exist',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_game',
          {
            gameId: 2026029999,
          },
        )).toMatch(/No NHL game with ID 2026029999/);
      },
    );

    it(
      'rejects a team that did not play in the game',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_game',
          {
            gameId: 2026020497,
            team: 'Leafs',
          },
        )).toMatch(/TOR didn't play in it/);
      },
    );

    it(
      'reports how a final game ended, with full names and IDs',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_game',
          {
            gameId: 2026020497,
          },
        );
        const scoring = output.scoring as { scorer: string, scorerId: number }[];

        expect((output.game as { endedIn?: string }).endedIn).toMatch(/^(REG|OT|SO)$/);
        expect(scoring[0]!.scorer).toMatch(/^\S+ \S+/);
        expect(scoring[0]!.scorer).not.toMatch(/^[A-Z]\. /);
        expect(scoring[0]!.scorerId).toBeGreaterThan(8_000_000);
      },
    );

    it(
      'lists shootout attempts',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_game',
          {
            gameId: 2026020024,
          },
        );
        const shootout = output.shootout as { gameWinner?: boolean }[];

        expect((output.game as { endedIn?: string }).endedIn).toBe('SO');
        expect(shootout.length).toBeGreaterThan(0);
        expect(shootout.some((attempt: { gameWinner?: boolean }): boolean => (attempt.gameWinner === true))).toBe(true);
      },
    );

    it(
      'filters the play-by-play by period and type',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_game',
          {
            gameId: 2026020497,
            detail: 'plays',
            playsPeriod: 1,
            playTypes: [
              'penalty',
            ],
          },
        );
        const plays = output.plays as { period: string, type: string }[];

        expect(plays.every((play: { period: string, type: string }): boolean => (play.period === '1st' && play.type === 'penalty'))).toBe(true);
      },
    );
  },
);

describe(
  'player edge cases',
  (): void => {
    it(
      'finds active players that historical players would crowd out',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'search_players',
          {
            query: 'Brennan',
            limit: 10,
          },
        );
        const names = (output.players as { name: string }[]).map((player: { name: string }): string => (player.name));

        expect(names).toEqual(expect.arrayContaining([
          'Kyle Brennan',
          'Owen Brennan',
          'Liam Brennan',
        ]));
      },
    );

    it(
      'asks for an ID when players share a full name',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_player',
          {
            player: 'Erik Lund',
          },
        )).toMatch(/share the same name, so pass the player ID/);
      },
    );

    it(
      'returns an empty playoff log with a note instead of failing',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_player_game_log',
          {
            player: 'Alex Mercer',
            gameType: 'playoffs',
          },
        );

        expect(output.games).toEqual([]);
        expect(notes(output)).toMatch(/No playoff games for Alex Mercer in 2026-27/);
      },
    );

    it(
      'filters the game log by opponent',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_player_game_log',
          {
            player: 'Alex Mercer',
            opponent: 'Calgary',
          },
        );
        const games = output.games as { opponent: string }[];

        expect(games.length).toBeGreaterThan(0);
        expect(games.every((game: { opponent: string }): boolean => (game.opponent === 'CGY'))).toBe(true);
      },
    );

    it(
      'flags a long absence so the agent can look up why',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_player',
          {
            player: 'Viktor Hallberg',
          },
        );

        expect(output.lastGameDate).toBe('2026-10-08');
        expect(output.teamGamesSinceLastGame).toBeGreaterThanOrEqual(5);
        expect(notes(output)).toMatch(/ESPN lists the player as Injured Reserve/);
      },
    );
  },
);

describe(
  'team edge cases',
  (): void => {
    it(
      'accepts a goalie with no recorded wins or losses',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_team_stats',
          {
            team: 'BOS',
          },
          {
            transform: (url: string, body: unknown): unknown => {
              if (url.includes('/club-stats/')) {
                const goalie = (body as { goalies: Record<string, unknown>[] }).goalies[0]!;
                delete goalie.wins;
                delete goalie.losses;
              }

              return body;
            },
          },
        );

        expect((output.goalies as Record<string, unknown>[]).some((goalie: Record<string, unknown>): boolean => (goalie.wins === undefined))).toBe(true);
      },
    );

    it(
      'gives the full regular season record alongside the record in the games shown',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_team_schedule',
          {
            team: 'TOR',
            view: 'recent',
            limit: 1,
          },
        );
        const season = String(output.seasonRecord).split('-')
          .map(Number);

        expect(output.recordInGamesShown).toMatch(/^[01]-[01]-[01]$/);
        expect(season.reduce((total: number, value: number): number => (total + value), 0)).toBeGreaterThan(20);
      },
    );

    it(
      'leaves preseason out of the season view by default',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_team_schedule',
          {
            team: 'TOR',
            view: 'season',
          },
        );

        expect((output.games as { gameType: string }[]).some((game: { gameType: string }): boolean => (game.gameType === 'preseason'))).toBe(false);
      },
    );

    it(
      'explains a relocated team in a later season',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_team_roster',
          {
            team: 'Coyotes',
          },
        )).toMatch(/ARI didn't play in 2026-27; its last season was 2023-24\. The franchise is now UTA/);
      },
    );

    it(
      'explains a team before its first season',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_team_schedule',
          {
            team: 'Utah',
            view: 'season',
            season: '2023-24',
          },
        )).toMatch(/first season was 2024-25\. Before that the franchise was ARI/);
      },
    );

    it(
      'notes when a team has no playoff stats',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_team_stats',
          {
            team: 'TOR',
            gameType: 'playoffs',
          },
        );

        expect(notes(output)).toMatch(/no playoff games/);
      },
    );
  },
);

describe(
  'league edge cases',
  (): void => {
    it(
      'marks a mid-season bracket as projected',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_playoff_bracket',
          {},
        );

        expect(output.projected).toBe(true);
        expect(notes(output)).toMatch(/projected from current standings/);
      },
    );

    it(
      'rejects a future season bracket',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_playoff_bracket',
          {
            season: '2030-31',
          },
        )).toMatch(/hasn't started/);
      },
    );

    it(
      'limits standings to the top teams per group',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_standings',
          {
            view: 'league',
            limit: 5,
          },
        );

        expect((output.groups as { teams: unknown[] }[])[0]!.teams).toHaveLength(5);
      },
    );

    it(
      'shows wildcard teams how far they are from a playoff spot',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_standings',
          {
            view: 'wildcard',
            group: 'Eastern',
          },
        );
        const out = (output.groups as { teams: { wildcardSlot: string, pointsBehindCutoff?: number }[] }[])[0]!.teams.filter((team: { wildcardSlot: string }): boolean => (team.wildcardSlot === 'out'));

        expect(out.length).toBeGreaterThan(0);
        expect(out.every((team: { pointsBehindCutoff?: number }): boolean => ((team.pointsBehindCutoff ?? -1) >= 0))).toBe(true);
      },
    );
  },
);

describe(
  'leaders, draft and raw request edge cases',
  (): void => {
    it(
      'shows where one team ranks',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_stat_leaders',
          {
            category: 'team',
            stat: 'points',
            team: 'TOR',
          },
        );
        const leaders = output.leaders as { team: string, rank: number }[];

        expect(leaders).toHaveLength(1);
        expect(leaders[0]!.team).toBe('TOR');
        expect(notes(output)).toMatch(/where TOR ranks/);
      },
    );

    it(
      'notes filters that do not apply',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_stat_leaders',
          {
            category: 'goalie',
            stat: 'wins',
            position: 'D',
          },
        );

        expect(notes(output)).toMatch(/position "D" doesn't apply to goalie leaderboards/);
      },
    );

    it(
      'rejects a draft that has not happened',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'get_draft',
          {
            year: 2030,
          },
        )).toMatch(/hasn't happened/);
      },
    );

    it(
      'names the original owner of traded picks',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'get_draft',
          {
            year: 2025,
            limit: 300,
          },
        );

        expect((output.picks as { originalTeam?: string }[]).some((pick: { originalTeam?: string }): boolean => (Boolean(pick.originalTeam)))).toBe(true);
      },
    );

    it(
      'points the next page past the current start, and stays quiet on the last page',
      async (): Promise<void> => {
        const middle = await TestServer.call(
          'raw_request',
          {
            url: 'https://api.nhle.com/stats/rest/en/skater/summary?start=5&limit=5&cayenneExp=seasonId=20262027',
          },
        );
        const total = Number(/of (\d+)/.exec(notes(middle))![1]);
        const last = await TestServer.call(
          'raw_request',
          {
            url: `https://api.nhle.com/stats/rest/en/skater/summary?start=${total - 2}&limit=5&cayenneExp=seasonId=20262027`,
          },
        );

        expect(notes(middle)).toMatch(/rows 6 to 10 of \d+.*start=10&/);
        expect(notes(last)).toBe('');
      },
    );

    it(
      'says a non-JSON response will not succeed on retry',
      async (): Promise<void> => {
        expect(await TestServer.callError(
          'raw_request',
          {
            url: 'https://api-web.nhle.com/v1/season',
          },
          {
            transform: (): unknown => ('<html>not json</html>'),
          },
        )).toMatch(/something other than JSON.*Retrying won't help/);
      },
    );

    it(
      'flags a partial stats page',
      async (): Promise<void> => {
        const output = await TestServer.call(
          'raw_request',
          {
            url: 'https://api.nhle.com/stats/rest/en/skater/summary?limit=5&cayenneExp=seasonId=20262027',
          },
        );

        expect(notes(output)).toMatch(/partial page: rows 1 to 5 of \d+.*start=5&/);
      },
    );
  },
);
