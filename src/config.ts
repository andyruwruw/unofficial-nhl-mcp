// Packages
import { z } from 'zod';

/**
 * Settings the server reads from the environment at startup.
 */
export interface AppConfig {
  /**
   * Port the HTTP server listens on.
   */
  port: number;

  /**
   * IANA time zone used to resolve relative dates when a tool call doesn't pass one.
   */
  defaultTimezone: string;

  /**
   * Requests each client IP may make per minute in HTTP mode.
   */
  rateLimitPerMinute: number;

  /**
   * Maximum number of entries kept in the in-memory cache.
   */
  cacheMaxEntries: number;

  /**
   * Approximate size limit for the in-memory cache in bytes. Unset limits it by entry count only.
   */
  cacheMaxBytes?: number;

  /**
   * Directory for the persistent cache of data that never changes. Unset keeps everything in memory only.
   */
  cacheDir?: string;

  /**
   * Size limit for the persistent cache in bytes; the least recently used files are deleted beyond it.
   */
  cacheDirMaxBytes: number;

  /**
   * Tool names to leave out, e.g. to turn off betting odds or third-party sources.
   */
  disabledTools: string[];

  /**
   * Minimum pino log level written to stderr.
   */
  logLevel: LogLevel;
}

/**
 * Log levels accepted by `LOG_LEVEL`.
 */
export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';

/**
 * Thrown when an environment variable holds an invalid value.
 */
export class ConfigError extends Error {
  /**
   * Creates a config error.
   *
   * @param {string} message Description of every invalid variable.
   */
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

/**
 * Loads and validates the server configuration from environment variables.
 */
export class Config {
  /**
   * Zod schema mapping raw environment variables to an `AppConfig`.
   */
  private static readonly schema = z.object({
    PORT: z.coerce.number()
      .int()
      .min(1)
      .max(65535)
      .default(3000),
    NHL_DEFAULT_TZ: z.string()
      .refine(
        (value: string): boolean => (Config.isTimezone(value)),
        'must be a valid IANA time zone, e.g. America/New_York',
      )
      .default('America/New_York'),
    RATE_LIMIT_PER_MIN: z.coerce.number()
      .int()
      .positive()
      .default(60),
    CACHE_MAX_ENTRIES: z.coerce.number()
      .int()
      .positive()
      .default(2000),
    CACHE_MAX_MB: z.coerce.number()
      .positive()
      .optional(),
    CACHE_DIR: z.string().optional(),
    CACHE_DIR_MAX_MB: z.coerce.number()
      .positive()
      .default(500),
    DISABLED_TOOLS: z.string()
      .default('')
      .transform((value: string): string[] => (value.split(',').map((name: string): string => (name.trim()))
        .filter(Boolean))),
    LOG_LEVEL: z.enum([
      'fatal',
      'error',
      'warn',
      'info',
      'debug',
      'trace',
      'silent',
    ]).default('info'),
  });

  /**
   * Parses configuration from an environment object.
   *
   * @param {NodeJS.ProcessEnv} [env = process.env] Environment variables to read.
   * @returns {AppConfig} The validated configuration.
   */
  static fromEnv(env: NodeJS.ProcessEnv = process.env): AppConfig {
    const result = Config.schema.safeParse(Config.withoutBlanks(env));

    if (!result.success) {
      const problems = result.error.issues.map((issue: z.core.$ZodIssue): string => (`${issue.path.join('.')}: ${issue.message}`));

      throw new ConfigError(`Invalid configuration:\n  ${problems.join('\n  ')}`);
    }

    return {
      port: result.data.PORT,
      defaultTimezone: result.data.NHL_DEFAULT_TZ,
      rateLimitPerMinute: result.data.RATE_LIMIT_PER_MIN,
      cacheMaxEntries: result.data.CACHE_MAX_ENTRIES,
      cacheMaxBytes: result.data.CACHE_MAX_MB === undefined ? undefined : Config.megabytes(result.data.CACHE_MAX_MB),
      cacheDir: result.data.CACHE_DIR,
      cacheDirMaxBytes: Config.megabytes(result.data.CACHE_DIR_MAX_MB),
      disabledTools: result.data.DISABLED_TOOLS,
      logLevel: result.data.LOG_LEVEL,
    };
  }

  /**
   * Converts megabytes to bytes.
   *
   * @param {number} megabytes Size in MB.
   * @returns {number} Size in bytes.
   */
  static megabytes(megabytes: number): number {
    return Math.round(megabytes * 1024 * 1024);
  }

  /**
   * Checks whether a string is a time zone the runtime recognizes.
   *
   * @param {string} value Candidate IANA time zone name.
   * @returns {boolean} True when `Intl` accepts the zone.
   */
  static isTimezone(value: string): boolean {
    try {
      new Intl.DateTimeFormat(
        'en-US',
        {
          timeZone: value,
        },
      );

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Drops empty-string variables so they fall back to defaults instead of failing validation.
   *
   * @param {NodeJS.ProcessEnv} env Environment variables to filter.
   * @returns {Record<string, string>} Variables with non-empty values.
   */
  private static withoutBlanks(env: NodeJS.ProcessEnv): Record<string, string> {
    return Object.fromEntries(Object.entries(env).filter((entry: [string, string | undefined]): boolean => (entry[1] !== undefined && entry[1].trim() !== ''))) as Record<string, string>;
  }
}
