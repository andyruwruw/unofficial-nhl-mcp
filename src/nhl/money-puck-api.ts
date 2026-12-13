// Packages
import { LRUCache } from 'lru-cache';
import { z } from 'zod';

// Local Imports
import { CachePolicy } from './cache-policy';
import { NhlApi } from './nhl-api';

// Types
import type { NhlResponse } from './nhl-client';

/**
 * A MoneyPuck CSV row: numbers parsed, everything else as text.
 */
export type MoneyPuckRow = Record<string, string | number>;

/**
 * Which MoneyPuck season summary file to read.
 */
export type MoneyPuckFile = 'skaters' | 'goalies' | 'teams' | 'lines';

/**
 * MoneyPuck's season summary CSVs: expected goals, shot quality and line combinations. Free for non-commercial use with credit to MoneyPuck.com.
 */
export class MoneyPuckApi extends NhlApi {
  /**
   * Base URL of the season summary files.
   */
  static readonly BASE_URL = 'https://moneypuck.com/moneypuck/playerData/seasonSummary';

  /**
   * Credit line MoneyPuck asks for wherever its data is shown.
   */
  static readonly CREDIT = 'Data from MoneyPuck.com';

  /**
   * Team codes MoneyPuck used before 2021-22, mapped to the NHL's.
   */
  private static readonly TEAM_CODES: Readonly<Record<string, string>> = {
    'L.A': 'LAK',
    'N.J': 'NJD',
    'S.J': 'SJS',
    'T.B': 'TBL',
  };

  /**
   * Recently parsed files by URL and fetch time, so a cached CSV is parsed once.
   */
  private readonly parsed = new LRUCache<string, { fetchedAt: number, rows: MoneyPuckRow[] }>({
    max: 8,
  });

  /**
   * One season summary file, parsed.
   *
   * @param {number} startYear Year the season starts, e.g. 2026 for 2026-27.
   * @param {'regular' | 'playoffs'} gameType Regular season or playoffs.
   * @param {MoneyPuckFile} file Which file.
   * @param {boolean} past Whether the season is over, so the file never changes.
   * @returns {Promise<NhlResponse<MoneyPuckRow[]>>} The rows.
   */
  async seasonSummary(
    startYear: number,
    gameType: 'regular' | 'playoffs',
    file: MoneyPuckFile,
    past: boolean,
  ): Promise<NhlResponse<MoneyPuckRow[]>> {
    const url = `${MoneyPuckApi.BASE_URL}/${MoneyPuckApi.segment(startYear)}/${gameType}/${file}.csv`;
    const response = await this.client.get({
      url,
      ttl: CachePolicy.SEARCH,
      immutable: (): boolean => (past),
      format: 'text',
    });
    const text = z.string().parse(response.data);
    let parsed = this.parsed.get(url);

    if (parsed?.fetchedAt !== response.fetchedAt) {
      parsed = {
        fetchedAt: response.fetchedAt,
        rows: MoneyPuckApi.parse(text),
      };
      this.parsed.set(
        url,
        parsed,
      );
    }

    return {
      ...response,
      data: parsed.rows,
    };
  }

  /**
   * Parses CSV with a header row. Handles quoted fields; numeric fields become numbers, except integers too long to hold exactly (line IDs), which stay text. Old team codes become the NHL's.
   *
   * @param {string} text CSV text.
   * @returns {MoneyPuckRow[]} The rows.
   */
  static parse(text: string): MoneyPuckRow[] {
    const lines = text.split(/\r?\n/).filter((line: string): boolean => (line.length > 0));
    const header = MoneyPuckApi.fields(lines[0] ?? '');

    return lines.slice(1).map((line: string): MoneyPuckRow => {
      const values = MoneyPuckApi.fields(line);
      const row: MoneyPuckRow = {};

      header.forEach((name: string, index: number): void => {
        const value = values[index] ?? '';
        const number = Number(value);
        const exact = Number.isSafeInteger(number) || !/^-?\d+$/.test(value);

        if (!(name in row)) {
          row[name] = value !== '' && Number.isFinite(number) && exact ? number : MoneyPuckApi.TEAM_CODES[value] ?? value;
        }
      });

      return row;
    });
  }

  /**
   * Splits one CSV line into fields.
   *
   * @param {string} line CSV line.
   * @returns {string[]} The fields.
   */
  private static fields(line: string): string[] {
    const fields: string[] = [];
    let current = '';
    let quoted = false;

    for (let index = 0; index < line.length; index++) {
      const character = line[index]!;

      if (quoted) {
        if (character === '"' && line[index + 1] === '"') {
          current += '"';
          index++;
        } else if (character === '"') {
          quoted = false;
        } else {
          current += character;
        }
      } else if (character === '"') {
        quoted = true;
      } else if (character === ',') {
        fields.push(current);
        current = '';
      } else {
        current += character;
      }
    }

    fields.push(current);

    return fields;
  }
}
