// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { DateResolver } from '../../../src/resolve/date-resolver';
import { ResolveError } from '../../../src/resolve/resolve-error';

/**
 * 2026-12-09 04:30 UTC: still the evening of 2026-12-08 in North America.
 */
const LATE_GAME_NIGHT = new Date('2026-12-09T04:30:00Z');

/**
 * Builds a resolver frozen at an instant.
 *
 * @param {Date} instant Frozen clock.
 * @param {string} [zone = 'America/New_York'] Default zone.
 * @returns {DateResolver} The resolver.
 */
const at = (
  instant: Date,
  zone: string = 'America/New_York',
): DateResolver => (new DateResolver(
  zone,
  (): Date => (instant),
));

describe(
  'DateResolver',
  (): void => {
    it(
      'resolves relative words in the default zone, not UTC',
      (): void => {
        const resolver = at(LATE_GAME_NIGHT);

        expect(resolver.resolve()).toBe('2026-12-08');
        expect(resolver.resolve('yesterday')).toBe('2026-12-07');
        expect(resolver.resolve('Tomorrow')).toBe('2026-12-09');
      },
    );

    it(
      'resolves relative words in a requested zone',
      (): void => {
        const resolver = at(LATE_GAME_NIGHT);

        expect(resolver.resolve(
          'today',
          'Europe/Stockholm',
        )).toBe('2026-12-09');
        expect(resolver.resolve(
          'today',
          'America/Los_Angeles',
        )).toBe('2026-12-08');
      },
    );

    it(
      'crosses month and year boundaries',
      (): void => {
        const resolver = at(new Date('2027-01-01T17:00:00Z'));

        expect(resolver.resolve('yesterday')).toBe('2026-12-31');
        expect(DateResolver.addDays(
          '2028-02-28',
          1,
        )).toBe('2028-02-29');
      },
    );

    it(
      'accepts real calendar dates and rejects others',
      (): void => {
        const resolver = at(LATE_GAME_NIGHT);

        expect(resolver.resolve('2026-02-14')).toBe('2026-02-14');
        expect((): string => (resolver.resolve('2026-02-30'))).toThrow(ResolveError);
        expect((): string => (resolver.resolve('12/08/2026'))).toThrow(/YYYY-MM-DD/);
      },
    );

    it(
      'rejects unknown time zones',
      (): void => {
        expect((): string => (at(LATE_GAME_NIGHT).resolve(
          'today',
          'Mars/Olympus',
        ))).toThrow(/Unknown time zone/);
      },
    );

    it(
      'resolves months',
      (): void => {
        const resolver = at(LATE_GAME_NIGHT);

        expect(resolver.month()).toBe('2026-12');
        expect(resolver.month('2027-03')).toBe('2027-03');
        expect((): string => (resolver.month('2027-13'))).toThrow(/YYYY-MM/);
      },
    );

    it(
      'formats game times in UTC and local time with offset',
      (): void => {
        const resolver = at(LATE_GAME_NIGHT);

        expect(resolver.zoned('2026-12-09T00:00:00Z')).toEqual({
          utc: '2026-12-09T00:00:00Z',
          local: '2026-12-08T19:00:00-05:00',
          timezone: 'America/New_York',
        });
        expect(resolver.zoned(
          '2026-07-01T02:30:00Z',
          'America/Los_Angeles',
        ).local).toBe('2026-06-30T19:30:00-07:00');
        expect(resolver.zoned(
          '2026-12-09T00:00:00Z',
          'UTC',
        ).local).toBe('2026-12-09T00:00:00+00:00');
      },
    );
  },
);
