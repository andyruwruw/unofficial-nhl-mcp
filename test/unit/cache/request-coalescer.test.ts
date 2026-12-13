// Packages
import {
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { RequestCoalescer } from '../../../src/cache/request-coalescer';

describe(
  'RequestCoalescer',
  (): void => {
    it(
      'runs concurrent calls for the same key once',
      async (): Promise<void> => {
        const coalescer = new RequestCoalescer();
        let calls = 0;

        /**
         * Counts invocations and resolves on the next tick.
         *
         * @returns {Promise<number>} The call count at the time it ran.
         */
        const task = async (): Promise<number> => {
          calls++;
          await new Promise((resolve: (value: unknown) => void): void => {
            setTimeout(
              resolve,
              5,
            );
          });

          return calls;
        };

        const results = await Promise.all([
          coalescer.run(
            'k',
            task,
          ),
          coalescer.run(
            'k',
            task,
          ),
          coalescer.run(
            'k',
            task,
          ),
        ]);

        expect(calls).toBe(1);
        expect(results).toEqual([
          1,
          1,
          1,
        ]);
        expect(coalescer.size).toBe(0);
      },
    );

    it(
      'runs different keys separately',
      async (): Promise<void> => {
        const coalescer = new RequestCoalescer();
        let calls = 0;

        /**
         * Counts invocations.
         *
         * @returns {Promise<number>} The call count.
         */
        const task = async (): Promise<number> => (++calls);

        await Promise.all([
          coalescer.run(
            'a',
            task,
          ),
          coalescer.run(
            'b',
            task,
          ),
        ]);

        expect(calls).toBe(2);
      },
    );

    it(
      'shares a rejection and clears the key afterwards',
      async (): Promise<void> => {
        const coalescer = new RequestCoalescer();

        /**
         * Always fails.
         *
         * @returns {Promise<never>} A rejected promise.
         */
        const failing = async (): Promise<never> => {
          throw new Error('boom');
        };

        await expect(Promise.all([
          coalescer.run(
            'k',
            failing,
          ),
          coalescer.run(
            'k',
            failing,
          ),
        ])).rejects.toThrow('boom');
        expect(coalescer.size).toBe(0);
        expect(await coalescer.run(
          'k',
          async (): Promise<string> => ('ok'),
        )).toBe('ok');
      },
    );
  },
);
