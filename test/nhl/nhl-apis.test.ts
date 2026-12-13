// Packages
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { NhlNotFoundError } from '../../src/nhl/nhl-errors';
import { TestNhl } from '../support/test-nhl';

// Types
import type { TestNhlContext } from '../support/test-nhl';

/**
 * A finished regular-season game: VGK at BOS, 2026-12-08.
 */
const FINAL_GAME = 2026020497;

/**
 * Alex Mercer.
 */
const SKATER = 8990001;

/**
 * Viktor Hallberg, NYR goalie.
 */
const GOALIE = 8990002;

describe(
  'fake NHL API',
  (): void => {
    let nhl: TestNhlContext;

    beforeEach((): void => {
      nhl = TestNhl.create();
    });

    /**
     * Fails the test if any response drifted from its schema.
     */
    const expectNoDrift = (): void => {
      expect(TestNhl.driftWarnings(nhl)).toEqual([]);
    };

    it(
      'parses the season list',
      async (): Promise<void> => {
        const response = await nhl.web.seasons();

        expect(response.data.at(-1)).toBeGreaterThanOrEqual(20262027);
        expectNoDrift();
      },
    );

    it(
      'parses scores and schedule for a date',
      async (): Promise<void> => {
        const score = await nhl.web.score('2026-12-08');
        const schedule = await nhl.web.schedule('2026-12-08');

        expect(score.data.games.length).toBeGreaterThan(0);
        expect(schedule.data.gameWeek.length).toBe(7);
        expectNoDrift();
      },
    );

    it(
      'parses every gamecenter endpoint for a finished game',
      async (): Promise<void> => {
        const landing = await nhl.web.gameLanding(FINAL_GAME);
        const boxscore = await nhl.web.boxscore(FINAL_GAME);
        const rightRail = await nhl.web.rightRail(
          FINAL_GAME,
          landing.data.gameState,
        );
        const playByPlay = await nhl.web.playByPlay(FINAL_GAME);

        expect(landing.data.summary?.scoring?.length).toBeGreaterThan(0);
        expect(boxscore.data.playerByGameStats?.homeTeam.goalies.length).toBeGreaterThan(0);
        expect(rightRail.data.teamGameStats?.length).toBeGreaterThan(0);
        expect(playByPlay.data.plays.length).toBeGreaterThan(0);
        expectNoDrift();
      },
    );

    it(
      'raises not found for an unknown game',
      async (): Promise<void> => {
        await expect(nhl.web.gameLanding(1)).rejects.toThrow(NhlNotFoundError);
      },
    );

    it(
      'parses standings',
      async (): Promise<void> => {
        const response = await nhl.web.standings('2026-12-08');

        expect(response.data.standings).toHaveLength(32);
        expectNoDrift();
      },
    );

    it(
      'parses team endpoints',
      async (): Promise<void> => {
        const roster = await nhl.web.roster(
          'TOR',
          20262027,
        );
        const season = await nhl.web.clubScheduleSeason(
          'TOR',
          20262027,
        );
        const month = await nhl.web.clubScheduleMonth(
          'TOR',
          '2026-12',
        );
        const stats = await nhl.web.clubStats(
          'TOR',
          20252026,
          2,
        );

        expect(roster.data.goalies.length).toBeGreaterThan(0);
        expect(season.data.games.length).toBeGreaterThan(80);
        expect(month.data.games.length).toBeGreaterThan(0);
        expect(stats.data.skaters.length).toBeGreaterThan(0);
        expectNoDrift();
      },
    );

    it(
      'parses player endpoints',
      async (): Promise<void> => {
        const skater = await nhl.web.playerLanding(SKATER);
        const goalie = await nhl.web.playerLanding(GOALIE);
        const log = await nhl.web.playerGameLog(
          SKATER,
          20252026,
          2,
        );
        const search = await nhl.web.searchPlayers({
          query: 'mercer',
          limit: 5,
        });

        expect(skater.data.position).toBe('C');
        expect(goalie.data.position).toBe('G');
        expect(log.data.gameLog.length).toBeGreaterThan(0);
        expect(search.data.map((result: { playerId: string }): string => (result.playerId))).toContain(String(SKATER));
        expectNoDrift();
      },
    );

    it(
      'parses playoff endpoints',
      async (): Promise<void> => {
        const bracket = await nhl.web.playoffBracket(2025);
        const series = await nhl.web.playoffSeries(
          20242025,
          'a',
        );

        expect(bracket.data.series).toHaveLength(15);
        expect(series.data.games.length).toBeGreaterThanOrEqual(4);
        expectNoDrift();
      },
    );

    it(
      'parses draft endpoints',
      async (): Promise<void> => {
        const rankings = await nhl.web.draftRankings(
          2026,
          1,
        );
        const picks = await nhl.web.draftPicks(
          2026,
          'all',
        );

        expect(rankings.data.rankings.length).toBeGreaterThan(0);
        expect(picks.data.picks.length).toBeGreaterThan(200);
        expectNoDrift();
      },
    );

    it(
      'runs stats reports and lists teams',
      async (): Promise<void> => {
        const skaters = await nhl.stats.report(
          'skater',
          'summary',
          {
            conditions: [
              {
                property: 'seasonId',
                operator: '=',
                value: 20252026,
              },
              {
                property: 'gameTypeId',
                operator: '=',
                value: 2,
              },
            ],
            sort: [
              {
                property: 'points',
                direction: 'DESC',
              },
            ],
            limit: 5,
          },
        );
        const teams = await nhl.stats.teams();

        expect(skaters.data.data).toHaveLength(5);
        expect(teams.data.some((team: { triCode: string }): boolean => (team.triCode === 'UTA'))).toBe(true);
        expectNoDrift();
      },
    );
  },
);
