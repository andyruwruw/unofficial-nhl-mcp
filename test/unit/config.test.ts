// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import {
  ConfigError,
  Config,
} from '../../src/config';

describe(
  'Config.fromEnv',
  (): void => {
    it(
      'applies defaults when nothing is set',
      (): void => {
        expect(Config.fromEnv({})).toEqual({
          port: 3000,
          defaultTimezone: 'America/New_York',
          rateLimitPerMinute: 60,
          cacheMaxEntries: 2000,
          cacheDirMaxBytes: 500 * 1024 * 1024,
          disabledTools: [],
          logLevel: 'info',
        });
      },
    );

    it(
      'reads overrides',
      (): void => {
        expect(Config.fromEnv({
          PORT: '8080',
          NHL_DEFAULT_TZ: 'America/Los_Angeles',
          RATE_LIMIT_PER_MIN: '10',
          CACHE_MAX_ENTRIES: '50',
          CACHE_MAX_MB: '64',
          CACHE_DIR: '/data/cache',
          CACHE_DIR_MAX_MB: '1.5',
          DISABLED_TOOLS: 'get_betting_odds, get_news',
          LOG_LEVEL: 'debug',
        })).toEqual({
          port: 8080,
          defaultTimezone: 'America/Los_Angeles',
          rateLimitPerMinute: 10,
          cacheMaxEntries: 50,
          cacheMaxBytes: 64 * 1024 * 1024,
          cacheDir: '/data/cache',
          cacheDirMaxBytes: 1_572_864,
          disabledTools: [
            'get_betting_odds',
            'get_news',
          ],
          logLevel: 'debug',
        });
      },
    );

    it(
      'treats blank values as unset',
      (): void => {
        expect(Config.fromEnv({
          PORT: '',
        }).port).toBe(3000);
      },
    );

    it(
      'rejects an unknown time zone',
      (): void => {
        expect((): void => {
          Config.fromEnv({
            NHL_DEFAULT_TZ: 'Mars/Olympus',
          });
        }).toThrow(ConfigError);
      },
    );

    it(
      'reports every invalid variable',
      (): void => {
        expect((): void => {
          Config.fromEnv({
            PORT: 'abc',
            LOG_LEVEL: 'loud',
          });
        }).toThrow(/PORT[\s\S]*LOG_LEVEL/);
      },
    );
  },
);
