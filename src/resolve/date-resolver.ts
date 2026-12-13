// Local Imports
import { ResolveError } from './resolve-error';

/**
 * A game time in UTC and in a chosen time zone.
 */
export interface ZonedTime {
  /**
   * ISO 8601 UTC timestamp.
   */
  utc: string;

  /**
   * ISO 8601 local timestamp with offset, e.g. `2026-12-08T19:00:00-05:00`.
   */
  local: string;

  /**
   * IANA time zone the local time is in.
   */
  timezone: string;
}

/**
 * Relative date words tools accept.
 */
export type RelativeDate = 'today' | 'yesterday' | 'tomorrow';

/**
 * Turns `YYYY-MM-DD` or relative dates into calendar dates in a time zone, and formats game times.
 */
export class DateResolver {
  /**
   * Strict calendar date pattern.
   */
  private static readonly DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

  /**
   * Strict calendar month pattern.
   */
  private static readonly MONTH = /^(\d{4})-(\d{2})$/;

  /**
   * Day offsets for relative date words.
   */
  private static readonly RELATIVE: Record<RelativeDate, number> = {
    yesterday: -1,
    today: 0,
    tomorrow: 1,
  };

  /**
   * Creates a resolver.
   *
   * @param {string} defaultTimezone Zone used when a call doesn't pass one.
   * @param {() => Date} [now = () => new Date()] Clock; tests pass a fixed one.
   */
  constructor(
    readonly defaultTimezone: string,
    readonly now: () => Date = (): Date => (new Date()),
  ) {}

  /**
   * Picks the time zone for a call.
   *
   * @param {string} [timezone] Zone the caller asked for.
   * @returns {string} A valid IANA zone.
   */
  zone(timezone?: string): string {
    if (!timezone) {
      return this.defaultTimezone;
    }

    try {
      new Intl.DateTimeFormat(
        'en-US',
        {
          timeZone: timezone,
        },
      );
    } catch {
      throw new ResolveError(`Unknown time zone "${timezone}". Use an IANA name such as America/New_York or America/Los_Angeles.`);
    }

    return timezone;
  }

  /**
   * Resolves a date input to `YYYY-MM-DD`.
   *
   * @param {string} [input = 'today'] `YYYY-MM-DD`, `today`, `yesterday` or `tomorrow`.
   * @param {string} [timezone] Zone that relative words are resolved in.
   * @returns {string} The calendar date.
   */
  resolve(
    input: string = 'today',
    timezone?: string,
  ): string {
    const value = input.trim().toLowerCase();

    if (value in DateResolver.RELATIVE) {
      return DateResolver.addDays(
        this.today(timezone),
        DateResolver.RELATIVE[value as RelativeDate],
      );
    }

    return DateResolver.parse(value);
  }

  /**
   * Resolves a month input to `YYYY-MM`.
   *
   * @param {string} [input] `YYYY-MM`, or omitted for the current month.
   * @param {string} [timezone] Zone that the current month is taken in.
   * @returns {string} The calendar month.
   */
  month(
    input?: string,
    timezone?: string,
  ): string {
    if (!input) {
      return this.today(timezone).slice(
        0,
        7,
      );
    }

    const match = DateResolver.MONTH.exec(input.trim());
    if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) {
      throw new ResolveError(`Invalid month "${input}". Use YYYY-MM, e.g. 2026-12.`);
    }

    return input.trim();
  }

  /**
   * Today's date in a time zone.
   *
   * @param {string} [timezone] Zone to use.
   * @returns {string} `YYYY-MM-DD`.
   */
  today(timezone?: string): string {
    return DateResolver.calendarDate(
      this.now(),
      this.zone(timezone),
    );
  }

  /**
   * Formats a UTC timestamp in UTC and a time zone.
   *
   * @param {string} utc ISO UTC timestamp from the NHL.
   * @param {string} [timezone] Zone for the local time.
   * @returns {ZonedTime} Both representations.
   */
  zoned(
    utc: string,
    timezone?: string,
  ): ZonedTime {
    const zone = this.zone(timezone);

    return {
      utc,
      local: DateResolver.localIso(
        new Date(utc),
        zone,
      ),
      timezone: zone,
    };
  }

  /**
   * Validates a `YYYY-MM-DD` string as a real calendar date.
   *
   * @param {string} value Candidate date.
   * @returns {string} The same date when valid.
   */
  static parse(value: string): string {
    const match = DateResolver.DATE.exec(value);
    if (match) {
      const date = new Date(Date.UTC(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
      ));

      if (date.toISOString().slice(
        0,
        10,
      ) === value) {
        return value;
      }
    }

    throw new ResolveError(`Invalid date "${value}". Use YYYY-MM-DD, or today, yesterday or tomorrow.`);
  }

  /**
   * Adds days to a calendar date.
   *
   * @param {string} date `YYYY-MM-DD`.
   * @param {number} days Days to add; may be negative.
   * @returns {string} The resulting `YYYY-MM-DD`.
   */
  static addDays(
    date: string,
    days: number,
  ): string {
    const [
      year,
      month,
      day,
    ] = date.split('-').map(Number) as [number, number, number];

    return new Date(Date.UTC(
      year,
      month - 1,
      day + days,
    )).toISOString()
      .slice(
        0,
        10,
      );
  }

  /**
   * Calendar date of an instant in a time zone.
   *
   * @param {Date} instant Moment in time.
   * @param {string} timezone IANA zone.
   * @returns {string} `YYYY-MM-DD`.
   */
  static calendarDate(
    instant: Date,
    timezone: string,
  ): string {
    return DateResolver.localIso(
      instant,
      timezone,
    ).slice(
      0,
      10,
    );
  }

  /**
   * ISO 8601 local time with offset for an instant in a time zone.
   *
   * @param {Date} instant Moment in time.
   * @param {string} timezone IANA zone.
   * @returns {string} e.g. `2026-12-08T19:00:00-05:00`.
   */
  static localIso(
    instant: Date,
    timezone: string,
  ): string {
    const parts = Object.fromEntries(new Intl.DateTimeFormat(
      'en-US',
      {
        timeZone: timezone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZoneName: 'longOffset',
      },
    ).formatToParts(instant)
      .map((part: Intl.DateTimeFormatPart): [string, string] => ([
        part.type,
        part.value,
      ])));
    const offset = parts.timeZoneName === 'GMT' ? '+00:00' : String(parts.timeZoneName).replace(
      'GMT',
      '',
    );

    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
  }
}
