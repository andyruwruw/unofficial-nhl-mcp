// Local Imports
import { TextMatcher } from './text-matcher';

// Types
import type { EspnInjury } from '../nhl/schemas/espn-schemas';
import type { NhlResponse } from '../nhl/nhl-client';
import type { EspnApi } from '../nhl/espn-api';
import type { TeamResolver } from './team-resolver';

/**
 * One injured player, with the team as an NHL abbreviation.
 */
export interface InjuryEntry {
  /**
   * Player name.
   */
  player: string;

  /**
   * NHL team abbreviation, or ESPN's team name when it can't be matched.
   */
  team?: string;

  /**
   * Position.
   */
  position?: string;

  /**
   * Out, Day-To-Day or Injured Reserve.
   */
  status: string;

  /**
   * Body part and detail, e.g. "Forearm (Fracture, Right)".
   */
  injury?: string;

  /**
   * Expected return date, YYYY-MM-DD.
   */
  expectedReturn?: string;

  /**
   * When the entry was last updated, ISO time.
   */
  updated: string;

  /**
   * One-line summary.
   */
  summary?: string;

  /**
   * Longer note.
   */
  details?: string;
}

/**
 * ESPN's league-wide injury report with teams mapped to NHL abbreviations.
 */
export class InjuryReport {
  /**
   * Creates the report reader.
   *
   * @param {EspnApi} espn ESPN API.
   * @param {TeamResolver} teams Team resolver, to map ESPN team names.
   */
  constructor(
    private readonly espn: EspnApi,
    private readonly teams: TeamResolver,
  ) {}

  /**
   * Every injury on the report.
   *
   * @returns {Promise<NhlResponse<InjuryEntry[]>>} The injuries and where they came from.
   */
  async all(): Promise<NhlResponse<InjuryEntry[]>> {
    const response = await this.espn.injuries();
    const entries: InjuryEntry[] = [];

    for (const group of response.data.injuries) {
      const team = await this.abbrev(group.displayName);

      for (const injury of group.injuries) {
        entries.push(InjuryReport.entry(
          injury,
          team,
        ));
      }
    }

    return {
      ...response,
      data: entries,
    };
  }

  /**
   * Finds a player's entry by name, preferring one on the given team.
   *
   * @param {InjuryEntry[]} entries Injuries.
   * @param {string} name Player name.
   * @param {string} [team] Team abbreviation.
   * @returns {InjuryEntry | undefined} The entry.
   */
  static find(
    entries: InjuryEntry[],
    name: string,
    team?: string,
  ): InjuryEntry | undefined {
    const wanted = TextMatcher.normalize(name);
    const matches = entries.filter((entry: InjuryEntry): boolean => (TextMatcher.normalize(entry.player) === wanted));

    return matches.find((entry: InjuryEntry): boolean => (entry.team === team)) ?? (matches.length === 1 ? matches[0] : undefined);
  }

  /**
   * Maps an ESPN team name to an NHL abbreviation.
   *
   * @param {string} name ESPN team name.
   * @returns {Promise<string>} The abbreviation, or the name when it doesn't resolve.
   */
  private async abbrev(name: string): Promise<string> {
    try {
      return (await this.teams.resolve(name)).abbrev;
    } catch {
      return name;
    }
  }

  /**
   * Trims one ESPN injury.
   *
   * @param {EspnInjury} injury ESPN injury.
   * @param {string} team NHL team abbreviation.
   * @returns {InjuryEntry} The entry.
   */
  private static entry(
    injury: EspnInjury,
    team: string,
  ): InjuryEntry {
    const qualifiers = [
      injury.details?.detail,
      injury.details?.side,
    ].filter(Boolean);
    const summary = injury.shortComment?.trim();
    const details = injury.longComment?.trim();

    return {
      player: injury.athlete.displayName,
      team,
      position: injury.athlete.position?.abbreviation,
      status: injury.status,
      injury: injury.details?.type ? `${injury.details.type}${qualifiers.length ? ` (${qualifiers.join(', ')})` : ''}` : undefined,
      expectedReturn: injury.details?.returnDate,
      updated: injury.date,
      summary: summary && summary.includes(' ') ? summary : undefined,
      details: details && details.includes(' ') && details !== summary ? details : undefined,
    };
  }
}
