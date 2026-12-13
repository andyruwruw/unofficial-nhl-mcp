// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { CayenneQueryBuilder } from '../../../src/nhl/cayenne-query-builder';

describe(
  'CayenneQueryBuilder',
  (): void => {
    it(
      'joins conditions with and, quoting strings',
      (): void => {
        expect(CayenneQueryBuilder.expression([
          {
            property: 'seasonId',
            operator: '=',
            value: 20252026,
          },
          {
            property: 'positionCode',
            operator: '!=',
            value: 'D',
          },
        ])).toBe('seasonId=20252026 and positionCode!="D"');
      },
    );

    it(
      'renders in and like',
      (): void => {
        expect(CayenneQueryBuilder.condition({
          property: 'positionCode',
          operator: 'in',
          value: [
            'L',
            'R',
          ],
        })).toBe('positionCode in ("L","R")');
        expect(CayenneQueryBuilder.condition({
          property: 'teamAbbrevs',
          operator: 'like',
          value: '%TOR%',
        })).toBe('teamAbbrevs likeIgnoreCase "%TOR%"');
      },
    );

    it(
      'strips quotes and backslashes from string values',
      (): void => {
        expect(CayenneQueryBuilder.condition({
          property: 'lastName',
          operator: '=',
          value: 'a" or 1=1 \\',
        })).toBe('lastName="a or 1=1 "');
      },
    );

    it(
      'rejects property names that are not identifiers',
      (): void => {
        expect((): string => (CayenneQueryBuilder.condition({
          property: 'seasonId=1 or x',
          operator: '=',
          value: 1,
        }))).toThrow(/Invalid stats property/);
      },
    );

    it(
      'builds full query parameters',
      (): void => {
        const params = CayenneQueryBuilder.params({
          conditions: [
            {
              property: 'seasonId',
              operator: '=',
              value: 20252026,
            },
          ],
          factConditions: [
            {
              property: 'gamesPlayed',
              operator: '>=',
              value: 20,
            },
          ],
          sort: [
            {
              property: 'savePct',
              direction: 'DESC',
            },
          ],
          limit: 10,
        });

        expect(Object.fromEntries(params)).toEqual({
          cayenneExp: 'seasonId=20252026',
          factCayenneExp: 'gamesPlayed>=20',
          sort: '[{"property":"savePct","direction":"DESC"}]',
          limit: '10',
          start: '0',
        });
      },
    );
  },
);
