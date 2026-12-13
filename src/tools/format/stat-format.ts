// Types
import type { LocalizedString } from '../../nhl/schemas/common-schemas';

/**
 * Small formatting helpers for stats and names.
 */
export class StatFormat {
  /**
   * Formats seconds as `m:ss`.
   *
   * @param {number | undefined} seconds Time in seconds.
   * @returns {string | undefined} e.g. `21:56`, or undefined when there's no value.
   */
  static toi(seconds: number | undefined): string | undefined {
    if (seconds === undefined || !Number.isFinite(seconds)) {
      return undefined;
    }

    const whole = Math.round(seconds);

    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(
      2,
      '0',
    )}`;
  }

  /**
   * Rounds a number to a fixed number of decimals.
   *
   * @param {number | undefined} value Number to round.
   * @param {number} [digits = 3] Decimal places.
   * @returns {number | undefined} The rounded number, or undefined.
   */
  static round(
    value: number | undefined,
    digits: number = 3,
  ): number | undefined {
    if (value === undefined || value === null || !Number.isFinite(value)) {
      return undefined;
    }

    const factor = 10 ** digits;

    return Math.round(value * factor) / factor;
  }

  /**
   * Joins localized first and last names.
   *
   * @param {LocalizedString | undefined} first First name.
   * @param {LocalizedString | undefined} last Last name.
   * @returns {string} The full name.
   */
  static name(
    first: LocalizedString | undefined,
    last: LocalizedString | undefined,
  ): string {
    return [
      first?.default,
      last?.default,
    ].filter(Boolean).join(' ');
  }

  /**
   * Formats a height in inches as feet and inches.
   *
   * @param {number | undefined} inches Height in inches.
   * @returns {string | undefined} e.g. `6'2"`.
   */
  static height(inches: number | undefined): string | undefined {
    if (!inches) {
      return undefined;
    }

    return `${Math.floor(inches / 12)}'${inches % 12}"`;
  }

  /**
   * Formats a number as an English ordinal.
   *
   * @param {number} value Whole number.
   * @returns {string} e.g. `1st`, `2nd`, `11th`, `23rd`.
   */
  static ordinal(value: number): string {
    const lastTwo = value % 100;
    const suffix = lastTwo >= 11 && lastTwo <= 13 ? 'th' : ([
      'th',
      'st',
      'nd',
      'rd',
    ][value % 10] ?? 'th');

    return `${value}${suffix}`;
  }

  /**
   * Formats a win-loss-overtime record.
   *
   * @param {number} wins Wins.
   * @param {number} losses Regulation losses.
   * @param {number} otLosses Overtime and shootout losses.
   * @returns {string} e.g. `23-7-4`.
   */
  static record(
    wins: number,
    losses: number,
    otLosses: number,
  ): string {
    return `${wins}-${losses}-${otLosses}`;
  }
}
