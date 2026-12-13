// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { CachePolicy } from '../../../src/nhl/cache-policy';

describe(
  'CachePolicy',
  (): void => {
    it(
      'caches finished games for a day',
      (): void => {
        expect(CachePolicy.forGameState('OFF')).toBe(CachePolicy.FINAL);
        expect(CachePolicy.forGameState('FINAL')).toBe(CachePolicy.FINAL);
      },
    );

    it(
      'caches live and pregame states briefly',
      (): void => {
        expect(CachePolicy.forGameState('LIVE')).toBe(CachePolicy.LIVE);
        expect(CachePolicy.forGameState('CRIT')).toBe(CachePolicy.LIVE);
        expect(CachePolicy.forGameState('PRE')).toBe(CachePolicy.LIVE);
      },
    );

    it(
      'treats future and unknown states as schedule data',
      (): void => {
        expect(CachePolicy.forGameState('FUT')).toBe(CachePolicy.SCHEDULE);
        expect(CachePolicy.forGameState(undefined)).toBe(CachePolicy.SCHEDULE);
      },
    );

    it(
      'uses the shortest TTL across a list of games',
      (): void => {
        expect(CachePolicy.forGameStates([
          'OFF',
          'LIVE',
          'FUT',
        ])).toBe(CachePolicy.LIVE);
        expect(CachePolicy.forGameStates([
          'OFF',
          'OFF',
        ])).toBe(CachePolicy.FINAL);
        expect(CachePolicy.forGameStates([])).toBe(CachePolicy.SCHEDULE);
      },
    );

    it(
      'reads gameState from a body',
      (): void => {
        expect(CachePolicy.fromGameBody({
          gameState: 'OFF',
        })).toBe(CachePolicy.FINAL);
        expect(CachePolicy.fromGameBody(null)).toBe(CachePolicy.SCHEDULE);
      },
    );
  },
);
