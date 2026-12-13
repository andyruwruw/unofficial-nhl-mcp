// Packages
import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { z } from 'zod';

// Local Imports
import { SchemaParser } from '../../../src/nhl/schema-parser';

// Types
import type { AppLogger } from '../../../src/logger';

/**
 * A logger that records warnings.
 *
 * @returns {{ logger: AppLogger, warn: ReturnType<typeof vi.fn> }} The logger and its warn spy.
 */
const spyLogger = (): { logger: AppLogger, warn: ReturnType<typeof vi.fn> } => {
  const warn = vi.fn();

  return {
    logger: {
      warn,
    } as unknown as AppLogger,
    warn,
  };
};

const Schema = z.object({
  id: z.number(),
});

const Other = z.object({
  name: z.string(),
});

describe(
  'SchemaParser',
  (): void => {
    it(
      'returns the same result for the same body and warns once',
      (): void => {
        const { logger, warn } = spyLogger();
        const body = {
          id: 'drifted',
        };
        const first = SchemaParser.parse(
          Schema,
          body,
          'https://example.test/a',
          logger,
        );
        const second = SchemaParser.parse(
          Schema,
          body,
          'https://example.test/a',
          logger,
        );

        expect(first).toBe(body);
        expect(second).toBe(first);
        expect(warn).toHaveBeenCalledTimes(1);
      },
    );

    it(
      'keeps separate results for two schemas on one body',
      (): void => {
        const { logger, warn } = spyLogger();
        const body = {
          id: 1,
          name: 'Alex',
        };
        const byId = SchemaParser.parse(
          Schema,
          body,
          'https://example.test/b',
          logger,
        );
        const byName = SchemaParser.parse(
          Other,
          body,
          'https://example.test/b',
          logger,
        );

        expect(byId).toEqual({
          id: 1,
        });
        expect(byName).toEqual({
          name: 'Alex',
        });
        expect(warn).not.toHaveBeenCalled();
      },
    );

    it(
      'validates primitives on every call',
      (): void => {
        const { logger, warn } = spyLogger();

        for (let index = 0; index < 2; index++) {
          expect(SchemaParser.parse(
            Schema,
            'not an object',
            'https://example.test/c',
            logger,
          )).toBe('not an object');
        }

        expect(warn).toHaveBeenCalledTimes(2);
      },
    );
  },
);
