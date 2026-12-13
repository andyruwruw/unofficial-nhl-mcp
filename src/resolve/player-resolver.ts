// Local Imports
import { ResolveError } from './resolve-error';
import { TextMatcher } from './text-matcher';

// Types
import type { PlayerSearchResult } from '../nhl/schemas/player-schemas';
import type { WebApi } from '../nhl/web-api';

/**
 * A player picked from search results.
 */
export interface PlayerMatch {
  /**
   * NHL player ID.
   */
  playerId: number;

  /**
   * Full name.
   */
  name: string;

  /**
   * Position code: C, L, R, D or G.
   */
  position?: string;

  /**
   * Current team, or last team for retired players.
   */
  team?: string;

  /**
   * Whether the player is active.
   */
  active: boolean;
}

/**
 * A resolved player, plus other players the name could also have meant.
 */
export interface PlayerResolution {
  /**
   * The chosen player ID.
   */
  playerId: number;

  /**
   * Other players the input matched, when it was picked over them (for example the only active one).
   */
  alsoMatched: PlayerMatch[];
}

/**
 * Turns player names into player IDs using the NHL search API.
 */
export class PlayerResolver {
  /**
   * Search results to consider per lookup.
   */
  private static readonly SEARCH_LIMIT = 20;

  /**
   * Candidates listed in an ambiguity error.
   */
  private static readonly MAX_CANDIDATES = 8;

  /**
   * Creates a resolver.
   *
   * @param {WebApi} web Web API, for player search.
   */
  constructor(private readonly web: WebApi) {}

  /**
   * Searches players by name. Active players are searched separately and listed first, so historical players can't crowd them out of the results.
   *
   * @param {string} query Name or partial name.
   * @param {number} limit Maximum results.
   * @param {boolean} [activeOnly = false] Only return active players.
   * @returns {Promise<PlayerMatch[]>} Matches, active players first.
   */
  async search(
    query: string,
    limit: number,
    activeOnly: boolean = false,
  ): Promise<PlayerMatch[]> {
    const [
      active,
      all,
    ] = await Promise.all([
      this.web.searchPlayers({
        query,
        limit,
        activeOnly: true,
      }),
      activeOnly ? undefined : this.web.searchPlayers({
        query,
        limit,
        activeOnly: false,
      }),
    ]);
    const seen = new Set<number>();

    return [
      ...active.data,
      ...all?.data ?? [],
    ].map((result: PlayerSearchResult): PlayerMatch => (PlayerResolver.toMatch(result)))
      .filter((match: PlayerMatch): boolean => {
        if (seen.has(match.playerId)) {
          return false;
        }

        seen.add(match.playerId);
        return true;
      })
      .sort((a: PlayerMatch, b: PlayerMatch): number => (Number(b.active) - Number(a.active)))
      .slice(
        0,
        limit,
      );
  }

  /**
   * Resolves a player name or ID to one player ID.
   *
   * @param {string | number} input A numeric player ID, or a name such as `Connor McDavid` or `McDavid`.
   * @returns {Promise<number>} The player ID.
   */
  async resolve(input: string | number): Promise<number> {
    return (await this.resolveMatch(input)).playerId;
  }

  /**
   * Resolves a player name or ID, reporting other players the name also matched.
   *
   * @param {string | number} input A numeric player ID, or a name such as `Connor McDavid` or `McDavid`.
   * @returns {Promise<PlayerResolution>} The player ID and any other matches.
   */
  async resolveMatch(input: string | number): Promise<PlayerResolution> {
    const value = String(input).trim();
    if (/^\d{7}$/.test(value)) {
      return {
        playerId: Number(value),
        alsoMatched: [],
      };
    }

    const query = TextMatcher.normalize(value);
    if (!query) {
      throw new ResolveError('Player is empty. Pass a player name such as Connor McDavid, or an NHL player ID.');
    }

    const results = await this.search(
      value,
      PlayerResolver.SEARCH_LIMIT,
    );
    if (!results.length) {
      throw new ResolveError(`No player matches "${value}". Check the spelling, or call search_players with part of the name.`);
    }

    const exact = results.filter((match: PlayerMatch): boolean => (TextMatcher.normalize(match.name) === query));
    const lastName = results.filter((match: PlayerMatch): boolean => (TextMatcher.normalize(match.name).endsWith(` ${query}`)));
    const words = query.split(' ');

    if (!exact.length && !lastName.length && words.length > 1) {
      const shortened = await this.byShortName(words);
      if (shortened) {
        return shortened;
      }
    }

    const related = words.length > 1 ? results.filter((match: PlayerMatch): boolean => (PlayerResolver.covers(
      match.name,
      words,
    ))) : results;
    if (!related.length) {
      throw new ResolveError(`No player matches "${value}". Check the spelling, or call search_players with part of the name.`);
    }

    for (const pool of [
      exact,
      lastName,
      related,
    ]) {
      if (pool.length === 1) {
        return {
          playerId: pool[0]!.playerId,
          alsoMatched: [],
        };
      }

      const active = pool.filter((match: PlayerMatch): boolean => (match.active));
      if (active.length === 1) {
        return {
          playerId: active[0]!.playerId,
          alsoMatched: pool.filter((match: PlayerMatch): boolean => (match !== active[0])),
        };
      }

      if (pool.length > 1) {
        const shown = active.length ? active : pool;

        throw PlayerResolver.ambiguous(
          value,
          shown,
        );
      }
    }

    throw PlayerResolver.ambiguous(
      value,
      related,
    );
  }

  /**
   * Finds a player named with a short first name, such as Sam for Samuel or Mitch for Mitchell, by searching the last name.
   *
   * @param {string[]} words Normalized query words.
   * @returns {Promise<PlayerResolution | undefined>} The player, when exactly one (or one active) fits.
   */
  private async byShortName(words: string[]): Promise<PlayerResolution | undefined> {
    const surname = words.at(-1)!;
    const fits = (await this.search(
      surname,
      PlayerResolver.SEARCH_LIMIT,
    )).filter((match: PlayerMatch): boolean => {
      const name = TextMatcher.normalize(match.name).split(' ');

      return name.at(-1) === surname && name[0]!.startsWith(words[0]!);
    });
    const active = fits.filter((match: PlayerMatch): boolean => (match.active));
    const chosen = fits.length === 1 ? fits[0] : active.length === 1 ? active[0] : undefined;

    return chosen ? {
      playerId: chosen.playerId,
      alsoMatched: fits.filter((match: PlayerMatch): boolean => (match !== chosen)),
    } : undefined;
  }

  /**
   * Whether every query word starts a word of the name, or appears in it with spaces and punctuation removed (oreilly in O'Reilly).
   *
   * @param {string} name Player name.
   * @param {string[]} words Normalized query words.
   * @returns {boolean} True when the name covers the query.
   */
  private static covers(
    name: string,
    words: string[],
  ): boolean {
    const parts = TextMatcher.normalize(name).split(' ');
    const compact = parts.join('');

    return words.every((word: string): boolean => (compact.includes(word) || parts.some((part: string): boolean => (part.startsWith(word)))));
  }

  /**
   * Explains that a name was resolved to the only active player among several matches.
   *
   * @param {string} input Original input.
   * @param {PlayerMatch[]} alsoMatched The players not chosen.
   * @returns {string} A note for the tool output.
   */
  static alsoMatchedNote(
    input: string,
    alsoMatched: PlayerMatch[],
  ): string {
    const others = alsoMatched.slice(
      0,
      5,
    ).map((match: PlayerMatch): string => (`${match.name} (${match.active ? 'active' : 'inactive'}, id ${match.playerId})`));

    return `"${input}" also matches ${others.join(', ')}. Showing the only active one; pass a player ID for another.`;
  }

  /**
   * Builds an ambiguity error listing candidates.
   *
   * @param {string} input Original input.
   * @param {PlayerMatch[]} matches Candidates.
   * @returns {ResolveError} The error.
   */
  private static ambiguous(
    input: string,
    matches: PlayerMatch[],
  ): ResolveError {
    const candidates = matches.slice(
      0,
      PlayerResolver.MAX_CANDIDATES,
    ).map((match: PlayerMatch): string => (`${match.name} (${[
      match.position,
      match.team,
      match.active ? 'active' : 'inactive',
    ].filter(Boolean).join(', ')}; id ${match.playerId})`));

    const shown = matches.slice(
      0,
      PlayerResolver.MAX_CANDIDATES,
    );
    const sameName = new Set(shown.map((match: PlayerMatch): string => (TextMatcher.normalize(match.name)))).size === 1;
    const more = matches.length > shown.length ? ` (and ${matches.length - shown.length} more; use search_players to see them)` : '';

    return new ResolveError(
      `"${input}" matches more than one player: ${candidates.join('; ')}${more}. ${sameName ? 'They share the same name, so pass the player ID.' : 'Pass the full name or the player ID.'}`,
      candidates,
    );
  }

  /**
   * Converts a raw search result.
   *
   * @param {PlayerSearchResult} result Search API result.
   * @returns {PlayerMatch} The match.
   */
  private static toMatch(result: PlayerSearchResult): PlayerMatch {
    return {
      playerId: Number(result.playerId),
      name: result.name,
      position: result.positionCode ?? undefined,
      team: result.teamAbbrev ?? result.lastTeamAbbrev ?? undefined,
      active: result.active,
    };
  }
}
