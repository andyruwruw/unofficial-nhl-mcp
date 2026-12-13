// Packages
import {
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest';
import pino from 'pino';

// Local Imports
import { MemoryCacheStore } from '../../src/cache/memory-cache-store';
import { SeasonResolver } from '../../src/resolve/season-resolver';
import { DateResolver } from '../../src/resolve/date-resolver';
import { MoneyPuckApi } from '../../src/nhl/money-puck-api';
import { RecordsApi } from '../../src/nhl/records-api';
import { NhlClient } from '../../src/nhl/nhl-client';
import { StatsApi } from '../../src/nhl/stats-api';
import { EspnApi } from '../../src/nhl/espn-api';
import { WebApi } from '../../src/nhl/web-api';
import { Version } from '../../src/version';

// Types
import type { CapturedLog } from '../support/test-nhl';

/**
 * Finished game that will always exist: VGK at MTL, 2026-12-08.
 */
const FINAL_GAME = 2026020486;

/**
 * Long-career player, so every landing section is populated.
 */
const SKATER = 8478402;

/**
 * Goalie with NHL Edge data.
 */
const GOALIE = 8478048;

/**
 * Pino level number for warnings.
 */
const WARN = 40;

describe(
  'live NHL API contract',
  (): void => {
    const logs: CapturedLog[] = [];
    const logger = pino(
      {
        level: 'warn',
      },
      {
        write: (line: string): void => {
          logs.push(JSON.parse(line) as CapturedLog);
        },
      },
    );
    const client = new NhlClient({
      cache: new MemoryCacheStore(500),
      logger,
      userAgent: `${Version.USER_AGENT} contract-tests`,
    });
    const web = new WebApi(
      client,
      logger,
    );
    const stats = new StatsApi(
      client,
      logger,
    );
    const today = DateResolver.calendarDate(
      new Date(),
      'America/New_York',
    );
    let current = 0;

    beforeAll(async (): Promise<void> => {
      current = await new SeasonResolver(web).current();
    });

    /**
     * Asserts no response so far drifted from its schema, naming the URLs that did.
     */
    const expectNoDrift = (): void => {
      const drift = logs.filter((log: CapturedLog): boolean => (log.level === WARN && log.msg.includes('expected schema')));

      expect(
        drift.map((log: CapturedLog): unknown => ({
          url: log.url,
          issues: log.issues,
        })),
        'responses drifted from their schemas',
      ).toEqual([]);
    };

    it(
      'season list',
      async (): Promise<void> => {
        expect(current).toBeGreaterThanOrEqual(20262027);
        expectNoDrift();
      },
    );

    it(
      'scores and schedule for today',
      async (): Promise<void> => {
        await web.score(today);
        await web.schedule(today);
        expectNoDrift();
      },
    );

    it(
      'gamecenter for a finished game',
      async (): Promise<void> => {
        const landing = await web.gameLanding(FINAL_GAME);

        await web.boxscore(FINAL_GAME);
        await web.rightRail(
          FINAL_GAME,
          landing.data.gameState,
        );
        await web.playByPlay(FINAL_GAME);
        expectNoDrift();
      },
    );

    it(
      'current standings',
      async (): Promise<void> => {
        const response = await web.standings();

        expect(response.data.standings.length).toBeGreaterThanOrEqual(32);
        expectNoDrift();
      },
    );

    it(
      'team endpoints for the current season',
      async (): Promise<void> => {
        await web.roster(
          'TOR',
          current,
        );
        await web.clubScheduleSeason(
          'TOR',
          current,
        );
        await web.clubScheduleMonth('TOR');
        await web.clubStats(
          'TOR',
          current,
          2,
        );
        expectNoDrift();
      },
    );

    it(
      'player endpoints',
      async (): Promise<void> => {
        await web.playerLanding(SKATER);
        await web.playerGameLog(
          SKATER,
          current,
          2,
        );

        const search = await web.searchPlayers({
          query: 'mcdavid',
          limit: 5,
        });

        expect(search.data.length).toBeGreaterThan(0);
        expectNoDrift();
      },
    );

    it(
      'playoffs and draft',
      async (): Promise<void> => {
        await web.playoffBracket(SeasonResolver.endYear(current) - 1);
        await web.playoffSeries(
          current - 10001,
          'a',
        );
        await web.draftRankings();
        await web.draftPicks();
        expectNoDrift();
      },
    );

    it(
      'stats reports used by get_stat_leaders',
      async (): Promise<void> => {
        for (const [
          entity,
          report,
          property,
        ] of [
            [
              'skater',
              'summary',
              'points',
            ],
            [
              'skater',
              'realtime',
              'hits',
            ],
            [
              'skater',
              'timeonice',
              'ppTimeOnIcePerGame',
            ],
            [
              'goalie',
              'summary',
              'savePct',
            ],
            [
              'team',
              'summary',
              'powerPlayPct',
            ],
          ] as const) {
          const response = await stats.report(
            entity,
            report,
            {
              conditions: [
                {
                  property: 'seasonId',
                  operator: '=',
                  value: current - 10001,
                },
                {
                  property: 'gameTypeId',
                  operator: '=',
                  value: 2,
                },
              ],
              sort: [
                {
                  property,
                  direction: 'DESC',
                },
              ],
              limit: 1,
            },
          );

          expect(
            response.data.data[0],
            `${entity}/${report}`,
          ).toHaveProperty(property);
        }

        await stats.teams();
        expectNoDrift();
      },
    );

    it(
      'parses NHL Edge, odds, leaders and shift charts',
      async (): Promise<void> => {
        const skater = await web.edgeSkater(
          SKATER,
          current - 10001,
          2,
        );
        const goalie = await web.edgeGoalie(
          GOALIE,
          current - 10001,
          2,
        );
        const leaders = await web.leaders(
          'skater',
          current,
          2,
          3,
        );
        const shifts = await stats.shiftChart(
          FINAL_GAME,
          'OFF',
        );

        await web.odds('US');
        await web.leaders(
          'goalie',
          current,
          2,
          3,
        );

        expect(skater.data.skatingSpeed?.speedMax).toBeDefined();
        expect(goalie.data.shotLocationSummary.length).toBeGreaterThan(0);
        expect(leaders.data.points?.length).toBe(3);
        expect(shifts.data.data.length).toBeGreaterThan(100);
        expectNoDrift();
      },
    );

    it(
      'parses the NHL records site',
      async (): Promise<void> => {
        const records = new RecordsApi(
          client,
          logger,
        );
        const totals = await records.franchiseTeamTotals();
        const trophies = await records.trophies();
        const hart = trophies.data.find((trophy: { name: string }): boolean => (trophy.name.startsWith('Hart')))!;
        const awards = await records.awards(
          [
            {
              property: 'trophyId',
              operator: '=',
              value: hart.id,
            },
          ],
          3,
        );

        await records.franchiseDetails();
        await records.skaterCareers(
          5,
          3,
        );
        await records.goalieCareers(
          5,
          3,
        );

        expect(totals.data.some((row: { triCode: string }): boolean => (row.triCode === 'TOR'))).toBe(true);
        expect(awards.data).toHaveLength(3);
        expectNoDrift();
      },
    );

    it(
      'parses ESPN injuries, news and teams',
      async (): Promise<void> => {
        const espn = new EspnApi(
          client,
          logger,
        );
        const teams = await espn.teams();

        await espn.injuries();
        await espn.news(5);

        expect(teams.data.sports[0]?.leagues[0]?.teams.length).toBe(32);
        expectNoDrift();
      },
    );

    it(
      'reads MoneyPuck season summaries with the columns the tool uses',
      async (): Promise<void> => {
        const moneyPuck = new MoneyPuckApi(
          client,
          logger,
        );
        const start = Math.floor((current - 10001) / 10000);
        const columns = {
          skaters: [
            'playerId',
            'situation',
            'icetime',
            'gameScore',
            'I_F_xGoals',
            'onIce_xGoalsPercentage',
          ],
          goalies: [
            'playerId',
            'xGoals',
            'goals',
            'ongoal',
          ],
          teams: [
            'xGoalsPercentage',
            'corsiPercentage',
            'xGoalsFor',
          ],
          lines: [
            'lineId',
            'xGoalsPercentage',
            'icetime',
          ],
        } as const;

        for (const [file, names] of Object.entries(columns) as [keyof typeof columns, readonly string[]][]) {
          const rows = await moneyPuck.seasonSummary(
            start,
            'regular',
            file,
            true,
          );

          for (const name of names) {
            expect(
              rows.data[0],
              `${file}.${name}`,
            ).toHaveProperty(name);
          }
        }
      },
    );
  },
);
