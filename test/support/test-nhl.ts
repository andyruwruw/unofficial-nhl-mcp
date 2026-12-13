// Packages
import pino from 'pino';

// Local Imports
import { MemoryCacheStore } from '../../src/cache/memory-cache-store';
import { NhlClient } from '../../src/nhl/nhl-client';
import { StatsApi } from '../../src/nhl/stats-api';
import { WebApi } from '../../src/nhl/web-api';
import { FakeFetch } from './fake-nhl/fake-fetch';

// Types
import type { AppLogger } from '../../src/logger';

/**
 * A log record captured during a test.
 */
export interface CapturedLog {
  /**
   * Pino numeric level.
   */
  level: number;

  /**
   * Log message.
   */
  msg: string;

  /**
   * Any other fields.
   */
  [key: string]: unknown;
}

/**
 * NHL API objects wired to the fake NHL API, plus captured logs.
 */
export interface TestNhlContext {
  /**
   * Network client using the fake fetch.
   */
  client: NhlClient;

  /**
   * The client's cache, for inspecting what was stored.
   */
  cache: MemoryCacheStore;

  /**
   * Web API wrapper.
   */
  web: WebApi;

  /**
   * Stats API wrapper.
   */
  stats: StatsApi;

  /**
   * Logger that records into `logs`.
   */
  logger: AppLogger;

  /**
   * Every log record written.
   */
  logs: CapturedLog[];
}

/**
 * Builds fake-backed NHL API objects for tests.
 */
export class TestNhl {
  /**
   * Pino level number for warnings.
   */
  static readonly WARN = 40;

  /**
   * Creates a context with an empty cache.
   *
   * @returns {TestNhlContext} Fresh API objects.
   */
  static create(): TestNhlContext {
    const logs: CapturedLog[] = [];
    const logger = pino(
      {
        level: 'debug',
      },
      {
        write: (line: string): void => {
          logs.push(JSON.parse(line) as CapturedLog);
        },
      },
    );
    const cache = new MemoryCacheStore(1000);
    const client = new NhlClient({
      cache,
      logger,
      userAgent: 'unofficial-nhl-mcp-test',
      fetch: FakeFetch.create(),
      maxRetries: 0,
    });

    return {
      client,
      cache,
      web: new WebApi(
        client,
        logger,
      ),
      stats: new StatsApi(
        client,
        logger,
      ),
      logger,
      logs,
    };
  }

  /**
   * Schema drift warnings captured so far.
   *
   * @param {TestNhlContext} context Context to inspect.
   * @returns {CapturedLog[]} Warnings about responses that didn't match their schema.
   */
  static driftWarnings(context: TestNhlContext): CapturedLog[] {
    return context.logs.filter((log: CapturedLog): boolean => (log.level === TestNhl.WARN && log.msg.includes('expected schema')));
  }
}
