// Packages
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { TestNhl } from '../support/test-nhl';

// Types
import type { TestNhlContext } from '../support/test-nhl';

/**
 * Official final game: VGK at BOS, 2026-12-08.
 */
const FINAL_GAME = 2026020497;

describe(
  'which responses are cached as immutable',
  (): void => {
    let nhl: TestNhlContext;

    beforeEach((): void => {
      nhl = TestNhl.create();
    });

    /**
     * Reads the immutable flag stored for a URL.
     *
     * @param {string} fragment Unique part of the URL.
     * @returns {Promise<boolean | undefined>} The flag, or undefined when nothing matched.
     */
    const immutable = async (fragment: string): Promise<boolean | undefined> => {
      for (const key of nhl.cache.keys()) {
        if (key.includes(fragment)) {
          return (await nhl.cache.get(key))?.immutable;
        }
      }

      return undefined;
    };

    it(
      'marks official final games and fully final dates',
      async (): Promise<void> => {
        const landing = await nhl.web.gameLanding(FINAL_GAME);

        await nhl.web.boxscore(FINAL_GAME);
        await nhl.web.rightRail(
          FINAL_GAME,
          landing.data.gameState,
        );
        await nhl.web.score('2026-12-08');

        expect(await immutable('/landing')).toBe(true);
        expect(await immutable('/boxscore')).toBe(true);
        expect(await immutable('/right-rail')).toBe(true);
        expect(await immutable('/score/2026-12-08')).toBe(true);
      },
    );

    it(
      'marks past seasons but not the current one',
      async (): Promise<void> => {
        await nhl.web.clubStats(
          'TOR',
          20252026,
          2,
        );
        await nhl.web.roster(
          'TOR',
          20262027,
        );

        expect(await immutable('/club-stats/TOR/20252026')).toBe(true);
        expect(await immutable('/roster/TOR/20262027')).toBe(false);
      },
    );

    it(
      'marks a completed draft but not standings',
      async (): Promise<void> => {
        await nhl.web.draftPicks(
          2026,
          'all',
        );
        await nhl.web.standings('2026-12-08');

        expect(await immutable('/draft/picks/2026/all')).toBe(true);
        expect(await immutable('/standings/')).toBe(false);
      },
    );

    it(
      'does not mark a week that still has games to play',
      async (): Promise<void> => {
        await nhl.web.schedule('2026-12-08');

        expect(await immutable('/schedule/2026-12-08')).toBe(false);
      },
    );
  },
);
