// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { SeasonResolver } from '../../../src/resolve/season-resolver';

describe(
  'SeasonResolver',
  (): void => {
    it(
      'parses every accepted format',
      (): void => {
        expect(SeasonResolver.parse('2025-26')).toBe(20252026);
        expect(SeasonResolver.parse('2025-2026')).toBe(20252026);
        expect(SeasonResolver.parse('20252026')).toBe(20252026);
        expect(SeasonResolver.parse(20252026)).toBe(20252026);
        expect(SeasonResolver.parse('2025')).toBe(20252026);
        expect(SeasonResolver.parse(' 2025/26 ')).toBe(20252026);
      },
    );

    it(
      'handles the century rollover',
      (): void => {
        expect(SeasonResolver.parse('1999-00')).toBe(19992000);
        expect(SeasonResolver.label(19992000)).toBe('1999-00');
      },
    );

    it(
      'rejects non-consecutive years and garbage',
      (): void => {
        expect((): number => (SeasonResolver.parse('2025-27'))).toThrow(/Invalid season/);
        expect((): number => (SeasonResolver.parse('20252027'))).toThrow(/Invalid season/);
        expect((): number => (SeasonResolver.parse('last year'))).toThrow(/Invalid season/);
        expect((): number => (SeasonResolver.parse('1850'))).toThrow(/Invalid season/);
      },
    );

    it(
      'labels seasons and finds the playoff year',
      (): void => {
        expect(SeasonResolver.label(20252026)).toBe('2025-26');
        expect(SeasonResolver.endYear(20252026)).toBe(2026);
      },
    );
  },
);
