// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { PlayerResolver } from '../../../src/resolve/player-resolver';
import { ResolveError } from '../../../src/resolve/resolve-error';

// Types
import type { PlayerSearchResult } from '../../../src/nhl/schemas/player-schemas';
import type { WebApi } from '../../../src/nhl/web-api';

/**
 * A search result.
 *
 * @param {string} playerId Player ID.
 * @param {string} name Full name.
 * @returns {PlayerSearchResult} The result.
 */
const result = (playerId: string, name: string): PlayerSearchResult => ({
  playerId,
  name,
  positionCode: 'G',
  teamAbbrev: 'MTL',
  active: true,
});

/**
 * A resolver over a search that, like the real one, matches any word of a multi-word query.
 *
 * @param {Record<string, PlayerSearchResult[]>} answers Results by query.
 * @returns {PlayerResolver} The resolver.
 */
const resolver = (answers: Record<string, PlayerSearchResult[]>): PlayerResolver => (new PlayerResolver({
  searchPlayers: async ({ query }: { query: string }): Promise<{ data: PlayerSearchResult[] }> => ({
    data: answers[query] ?? [],
  }),
} as unknown as WebApi));

describe(
  'PlayerResolver',
  (): void => {
    it(
      'finds a player by a short first name',
      async (): Promise<void> => {
        const players = resolver({
          'Sam Montembeault': [
            result('8470001', 'Sam Bennett'),
            result('8470002', 'Sam Reinhart'),
          ],
          'montembeault': [result('8478470', 'Samuel Montembeault')],
        });

        expect(await players.resolve('Sam Montembeault')).toBe(8478470);
      },
    );

    it(
      'does not list unrelated players when nothing fits',
      async (): Promise<void> => {
        const players = resolver({
          'Sam Nobody': [
            result('8470001', 'Sam Bennett'),
            result('8470002', 'Sam Reinhart'),
          ],
        });
        const error = await players.resolve('Sam Nobody').catch((caught: unknown): unknown => (caught));

        expect(error).toBeInstanceOf(ResolveError);
        expect((error as Error).message).toMatch(/No player matches "Sam Nobody".*search_players/);
      },
    );
  },
);
