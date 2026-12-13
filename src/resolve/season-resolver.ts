// Local Imports
import { ResolveError } from './resolve-error';

// Types
import type { WebApi } from '../nhl/web-api';

/**
 * Turns season inputs into NHL season IDs such as 20252026.
 */
export class SeasonResolver {
  /**
   * `2025-26` or `2025-2026`.
   */
  private static readonly RANGE = /^(\d{4})\s*[-/]\s*(\d{2}|\d{4})$/;

  /**
   * `20252026`.
   */
  private static readonly NHL_ID = /^(\d{4})(\d{4})$/;

  /**
   * `2025`, read as the season that starts in that year.
   */
  private static readonly START_YEAR = /^(\d{4})$/;

  /**
   * First season in NHL history.
   */
  private static readonly FIRST_START_YEAR = 1917;

  /**
   * Creates a resolver.
   *
   * @param {WebApi} web Web API, for the current season.
   */
  constructor(private readonly web: WebApi) {}

  /**
   * The current season, from the NHL's own season list.
   *
   * @returns {Promise<number>} Season ID.
   */
  async current(): Promise<number> {
    const response = await this.web.seasons();
    const latest = response.data.at(-1);
    if (!latest) {
      throw new ResolveError('The NHL season list was empty; pass an explicit season such as 2025-26.');
    }

    return latest;
  }

  /**
   * Resolves a season input, defaulting to the current season.
   *
   * @param {string | number} [input] `2025-26`, `2025`, `20252026`, or omitted.
   * @returns {Promise<number>} Season ID.
   */
  async resolve(input?: string | number): Promise<number> {
    if (input === undefined || input === '') {
      return this.current();
    }

    return SeasonResolver.parse(input);
  }

  /**
   * Parses a season input without network access.
   *
   * @param {string | number} input `2025-26`, `2025-2026`, `2025` (the season starting that year) or `20252026`.
   * @returns {number} Season ID.
   */
  static parse(input: string | number): number {
    const value = String(input).trim();
    let startYear: number | undefined;
    let endYear: number | undefined;

    const range = SeasonResolver.RANGE.exec(value);
    const nhlId = SeasonResolver.NHL_ID.exec(value);
    const single = SeasonResolver.START_YEAR.exec(value);

    if (range) {
      startYear = Number(range[1]);
      endYear = range[2]!.length === 2 ? Math.floor(startYear / 100) * 100 + Number(range[2]) : Number(range[2]);

      if (endYear < startYear) {
        endYear += 100;
      }
    } else if (nhlId) {
      startYear = Number(nhlId[1]);
      endYear = Number(nhlId[2]);
    } else if (single) {
      startYear = Number(single[1]);
      endYear = startYear + 1;
    }

    if (startYear === undefined
      || endYear !== startYear + 1
      || startYear < SeasonResolver.FIRST_START_YEAR) {
      throw new ResolveError(`Invalid season "${value}". Use 2025-26, 20252026, or 2025 for the season starting in 2025.`);
    }

    return startYear * 10000 + endYear;
  }

  /**
   * Formats a season ID for people.
   *
   * @param {number} season Season ID such as 20252026.
   * @returns {string} e.g. `2025-26`.
   */
  static label(season: number): string {
    const start = Math.floor(season / 10000);

    return `${start}-${String(season % 100).padStart(
      2,
      '0',
    )}`;
  }

  /**
   * The calendar year a season's playoffs are played in.
   *
   * @param {number} season Season ID.
   * @returns {number} e.g. 2026 for 20252026.
   */
  static endYear(season: number): number {
    return season % 10000;
  }
}
