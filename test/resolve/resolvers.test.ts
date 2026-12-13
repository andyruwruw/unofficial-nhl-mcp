// Packages
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { PlayerResolver } from '../../src/resolve/player-resolver';
import { SeasonResolver } from '../../src/resolve/season-resolver';
import { TeamResolver } from '../../src/resolve/team-resolver';
import { ResolveError } from '../../src/resolve/resolve-error';
import { TestNhl } from '../support/test-nhl';

// Types
import type { TestNhlContext } from '../support/test-nhl';

describe(
  'resolvers against the fake NHL API',
  (): void => {
    let nhl: TestNhlContext;

    beforeEach((): void => {
      nhl = TestNhl.create();
    });

    describe(
      'SeasonResolver',
      (): void => {
        it(
          'defaults to the NHL current season',
          async (): Promise<void> => {
            const seasons = new SeasonResolver(nhl.web);

            expect(await seasons.resolve()).toBe(20262027);
            expect(await seasons.resolve('2019-20')).toBe(20192020);
          },
        );
      },
    );

    describe(
      'TeamResolver',
      (): void => {
        let teams: TeamResolver;

        beforeEach((): void => {
          teams = new TeamResolver(
            nhl.web,
            nhl.stats,
          );
        });

        it(
          'resolves abbreviations, names, cities and nicknames',
          async (): Promise<void> => {
            for (const input of [
              'TOR',
              'tor',
              'Toronto',
              'Maple Leafs',
              'toronto maple leafs',
              'Leafs',
            ]) {
              expect((await teams.resolve(input)).abbrev).toBe('TOR');
            }

            expect((await teams.resolve('Habs')).abbrev).toBe('MTL');
            expect((await teams.resolve('montreal')).abbrev).toBe('MTL');
            expect((await teams.resolve('St Louis')).abbrev).toBe('STL');
            expect((await teams.resolve('Bolts')).abbrev).toBe('TBL');
            expect((await teams.resolve('Mammoth')).abbrev).toBe('UTA');
            expect((await teams.resolve('Utah Hockey Club')).abbrev).toBe('UTA');
          },
        );

        it(
          'resolves historical teams',
          async (): Promise<void> => {
            const coyotes = await teams.resolve('Coyotes');

            expect(coyotes).toMatchObject({
              abbrev: 'ARI',
              active: false,
            });
            expect((await teams.resolve('Hartford Whalers')).abbrev).toBe('HFD');
          },
        );

        it(
          'prefers the current team when a name was reused',
          async (): Promise<void> => {
            expect(await teams.resolve('Winnipeg Jets')).toMatchObject({
              abbrev: 'WPG',
              active: true,
            });
          },
        );

        it(
          'lists candidates when the input is ambiguous',
          async (): Promise<void> => {
            const error = await teams.resolve('New York').catch((caught: unknown): unknown => (caught));

            expect(error).toBeInstanceOf(ResolveError);
            expect((error as ResolveError).candidates).toEqual([
              'NYI (New York Islanders)',
              'NYR (New York Rangers)',
            ]);
          },
        );

        it(
          'rejects unknown teams',
          async (): Promise<void> => {
            await expect(teams.resolve('Quebec Bulldogs FC')).rejects.toThrow(/No NHL team matches/);
          },
        );

        it(
          'lists 32 active teams',
          async (): Promise<void> => {
            const all = await teams.teams();

            expect(all.filter((team: { active: boolean }): boolean => (team.active))).toHaveLength(32);
          },
        );
      },
    );

    describe(
      'PlayerResolver',
      (): void => {
        let players: PlayerResolver;

        beforeEach((): void => {
          players = new PlayerResolver(nhl.web);
        });

        it(
          'passes numeric IDs through without searching',
          async (): Promise<void> => {
            expect(await players.resolve('8990001')).toBe(8990001);
            expect(await players.resolve(8990001)).toBe(8990001);
          },
        );

        it(
          'resolves full names and unique active last names',
          async (): Promise<void> => {
            expect(await players.resolve('Alex Mercer')).toBe(8990001);
            expect(await players.resolve('mercer')).toBe(8990001);
          },
        );

        it(
          'lists candidates when several active players share a name',
          async (): Promise<void> => {
            const error = await players.resolve('Brennan').catch((caught: unknown): unknown => (caught));

            expect(error).toBeInstanceOf(ResolveError);
            expect((error as ResolveError).candidates.length).toBeGreaterThan(1);
            expect((error as ResolveError).message).toMatch(/Kyle Brennan|Owen Brennan/);
          },
        );

        it(
          'reports no match',
          async (): Promise<void> => {
            await expect(players.resolve('Zzyzx Qwertyuiop')).rejects.toThrow(/No player matches/);
          },
        );
      },
    );
  },
);
