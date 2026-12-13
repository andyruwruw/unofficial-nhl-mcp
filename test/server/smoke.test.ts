// Packages
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import {
  afterEach,
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { McpServerFactory } from '../../src/server/mcp-server-factory';
import { NhlServices } from '../../src/server/nhl-services';
import { TestServer } from '../support/test-server';
import { Config } from '../../src/config';

// Types
import type { ConnectedServer } from '../support/test-server';

describe(
  'MCP server smoke test',
  (): void => {
    let connected: ConnectedServer | undefined;

    afterEach(async (): Promise<void> => {
      await connected?.close();
      connected = undefined;
    });

    it(
      'lists tools with schemas and read-only annotations',
      async (): Promise<void> => {
        connected = await TestServer.connect();

        const { tools } = await connected.client.listTools();
        const scores = tools.find((tool: { name: string }): boolean => (tool.name === 'get_scores'));

        expect(scores).toBeDefined();
        expect(scores!.outputSchema).toBeDefined();
        expect(scores!.annotations).toMatchObject({
          readOnlyHint: true,
          openWorldHint: true,
        });
        expect(connected.client.getInstructions()).toMatch(/not affiliated with the NHL/);
      },
    );

    it(
      'leaves out tools named in DISABLED_TOOLS',
      async (): Promise<void> => {
        const services = TestServer.services();
        const server = McpServerFactory.create(new NhlServices({
          config: Config.fromEnv({
            DISABLED_TOOLS: 'get_betting_odds,get_news',
          }),
          logger: services.logger,
        }));
        const client = new Client({
          name: 'test-client',
          version: '1.0.0',
        });
        const [
          clientTransport,
          serverTransport,
        ] = InMemoryTransport.createLinkedPair();

        await Promise.all([
          server.connect(serverTransport),
          client.connect(clientTransport),
        ]);

        const names = (await client.listTools()).tools.map((tool: { name: string }): string => (tool.name));

        await client.close();
        await server.close();

        expect(names).toContain('get_injuries');
        expect(names).not.toContain('get_betting_odds');
        expect(names).not.toContain('get_news');
      },
    );

    it(
      'calls a tool end to end',
      async (): Promise<void> => {
        connected = await TestServer.connect();

        const result = await connected.client.callTool({
          name: 'get_scores',
          arguments: {
            date: '2026-12-08',
            team: 'Habs',
          },
        });

        expect(result.isError).toBeFalsy();
        expect(result.structuredContent).toMatchObject({
          date: '2026-12-08',
          games: [
            {
              away: {
                abbrev: 'LAK',
                score: 5,
              },
              home: {
                abbrev: 'MTL',
                score: 2,
              },
              state: 'final',
              endedIn: 'REG',
            },
          ],
        });
      },
    );
  },
);
