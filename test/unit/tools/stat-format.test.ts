// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { StatFormat } from '../../../src/tools/format/stat-format';

describe(
  'StatFormat',
  (): void => {
    it(
      'formats ordinals',
      (): void => {
        expect([
          1,
          2,
          3,
          4,
          11,
          12,
          13,
          21,
          22,
          101,
          111,
        ].map((value: number): string => (StatFormat.ordinal(value)))).toEqual([
          '1st',
          '2nd',
          '3rd',
          '4th',
          '11th',
          '12th',
          '13th',
          '21st',
          '22nd',
          '101st',
          '111th',
        ]);
      },
    );

    it(
      'formats ice time, heights and rounding',
      (): void => {
        expect(StatFormat.toi(1379.12)).toBe('22:59');
        expect(StatFormat.toi(65)).toBe('1:05');
        expect(StatFormat.toi(undefined)).toBeUndefined();
        expect(StatFormat.height(74)).toBe('6\'2"');
        expect(StatFormat.round(0.915623)).toBe(0.916);
        expect(StatFormat.round(Number.NaN)).toBeUndefined();
      },
    );
  },
);
