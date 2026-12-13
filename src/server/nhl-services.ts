// Local Imports
import { LayeredCacheStore } from '../cache/layered-cache-store';
import { MemoryCacheStore } from '../cache/memory-cache-store';
import { DiskCacheStore } from '../cache/disk-cache-store';
import { PlayerResolver } from '../resolve/player-resolver';
import { SeasonResolver } from '../resolve/season-resolver';
import { TeamResolver } from '../resolve/team-resolver';
import { DateResolver } from '../resolve/date-resolver';
import { InjuryReport } from '../resolve/injury-report';
import { MoneyPuckApi } from '../nhl/money-puck-api';
import { RecordsApi } from '../nhl/records-api';
import { NhlClient } from '../nhl/nhl-client';
import { StatsApi } from '../nhl/stats-api';
import { EspnApi } from '../nhl/espn-api';
import { WebApi } from '../nhl/web-api';
import { Version } from '../version';

// Types
import type { CacheStore } from '../cache/cache-store';
import type { AppConfig } from '../config';
import type { AppLogger } from '../logger';

/**
 * Inputs for building the service graph.
 */
export interface NhlServicesOptions {
  /**
   * Validated configuration.
   */
  config: AppConfig;

  /**
   * Logger shared by every service.
   */
  logger: AppLogger;

  /**
   * Fetch implementation; tests pass a fake fetch.
   */
  fetch?: typeof fetch;

  /**
   * Cache backend; defaults to an in-memory LRU sized from config.
   */
  cache?: CacheStore;

  /**
   * Clock; tests pass a fixed one.
   */
  now?: () => Date;

  /**
   * Retries per NHL request; tests pass 0.
   */
  maxRetries?: number;
}

/**
 * Everything a tool needs: NHL API wrappers and input resolvers, built once per process.
 */
export class NhlServices {
  /**
   * Network client.
   */
  readonly client: NhlClient;

  /**
   * `api-web.nhle.com` wrapper.
   */
  readonly web: WebApi;

  /**
   * `api.nhle.com/stats/rest` wrapper.
   */
  readonly stats: StatsApi;

  /**
   * Date and time zone resolver.
   */
  readonly dates: DateResolver;

  /**
   * Season resolver.
   */
  readonly seasons: SeasonResolver;

  /**
   * Team resolver.
   */
  readonly teams: TeamResolver;

  /**
   * Player resolver.
   */
  readonly players: PlayerResolver;

  /**
   * `records.nhl.com` wrapper.
   */
  readonly records: RecordsApi;

  /**
   * ESPN wrapper, for injuries and news.
   */
  readonly espn: EspnApi;

  /**
   * MoneyPuck wrapper, for advanced stats.
   */
  readonly moneyPuck: MoneyPuckApi;

  /**
   * ESPN injury report with NHL team abbreviations.
   */
  readonly injuries: InjuryReport;

  /**
   * Configuration.
   */
  readonly config: AppConfig;

  /**
   * Shared logger.
   */
  readonly logger: AppLogger;

  /**
   * Builds the service graph.
   *
   * @param {NhlServicesOptions} options Configuration and overrides.
   */
  constructor(options: NhlServicesOptions) {
    const now = options.now ?? ((): Date => (new Date()));

    this.logger = options.logger;
    this.client = new NhlClient({
      cache: options.cache ?? NhlServices.cache(
        options.config,
        options.logger,
      ),
      logger: options.logger,
      userAgent: Version.USER_AGENT,
      fetch: options.fetch,
      maxRetries: options.maxRetries,
      now: (): number => (now().getTime()),
    });
    this.web = new WebApi(
      this.client,
      options.logger,
    );
    this.stats = new StatsApi(
      this.client,
      options.logger,
    );
    this.records = new RecordsApi(
      this.client,
      options.logger,
    );
    this.espn = new EspnApi(
      this.client,
      options.logger,
    );
    this.moneyPuck = new MoneyPuckApi(
      this.client,
      options.logger,
    );
    this.config = options.config;
    this.dates = new DateResolver(
      options.config.defaultTimezone,
      now,
    );
    this.seasons = new SeasonResolver(this.web);
    this.teams = new TeamResolver(
      this.web,
      this.stats,
      (): number => (now().getTime()),
    );
    this.players = new PlayerResolver(this.web);
    this.injuries = new InjuryReport(
      this.espn,
      this.teams,
    );
  }

  /**
   * Builds the cache: memory only, or memory in front of disk when `CACHE_DIR` is set.
   *
   * @param {AppConfig} config Configuration.
   * @param {AppLogger} logger Logger for the disk store.
   * @returns {CacheStore} The cache.
   */
  static cache(
    config: AppConfig,
    logger: AppLogger,
  ): CacheStore {
    const memory = new MemoryCacheStore(
      config.cacheMaxEntries,
      config.cacheMaxBytes,
    );
    if (!config.cacheDir) {
      return memory;
    }

    return new LayeredCacheStore(
      memory,
      new DiskCacheStore(
        config.cacheDir,
        logger,
        config.cacheDirMaxBytes,
      ),
    );
  }
}
