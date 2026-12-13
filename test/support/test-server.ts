// Packages
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { expect } from 'vitest';

// Local Imports
import { McpServerFactory } from '../../src/server/mcp-server-factory';
import { NhlServices } from '../../src/server/nhl-services';
import { ToolRegistry } from '../../src/tools/tool-registry';
import { FakeFetch } from './fake-nhl/fake-fetch';
import { Logger } from '../../src/logger';
import { Config } from '../../src/config';

// Types
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { FakeTransform } from './fake-nhl/fake-fetch';
import type { NhlTool } from '../../src/tools/nhl-tool';

/**
 * Frozen "now" for tool tests: midday Eastern on 2026-12-11.
 */
export const TEST_NOW = new Date('2026-12-11T17:00:00Z');

/**
 * Options for building test services.
 */
export interface TestServicesOptions {
  /**
   * Rewrites fake bodies, to simulate live games or drift.
   */
  transform?: FakeTransform;

  /**
   * Frozen clock; defaults to `TEST_NOW`.
   */
  now?: Date;
}

/**
 * A connected in-memory MCP client and server.
 */
export interface ConnectedServer {
  /**
   * MCP client talking to the server.
   */
  client: Client;

  /**
   * Closes both ends.
   */
  close: () => Promise<void>;
}

/**
 * Builds fake-backed services, servers and tool calls for tests.
 */
export class TestServer {
  /**
   * Builds services wired to the fake NHL API and a frozen clock.
   *
   * @param {TestServicesOptions} [options = {}] Overrides.
   * @returns {NhlServices} The services.
   */
  static services(options: TestServicesOptions = {}): NhlServices {
    const now = options.now ?? TEST_NOW;

    return new NhlServices({
      config: Config.fromEnv({}),
      logger: Logger.silent(),
      fetch: FakeFetch.create(options.transform),
      now: (): Date => (now),
      maxRetries: 0,
    });
  }

  /**
   * Connects an MCP client to a server over an in-memory transport.
   *
   * @param {TestServicesOptions} [options = {}] Overrides.
   * @returns {Promise<ConnectedServer>} The connected client.
   */
  static async connect(options: TestServicesOptions = {}): Promise<ConnectedServer> {
    const server = McpServerFactory.create(TestServer.services(options));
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

    return {
      client,
      close: async (): Promise<void> => {
        await client.close();
        await server.close();
      },
    };
  }

  /**
   * Calls a tool directly, asserts it succeeded and that its output matches the declared schema, and returns the structured output.
   *
   * @param {string} name Tool name.
   * @param {Record<string, unknown>} args Tool arguments.
   * @param {TestServicesOptions} [options = {}] Overrides.
   * @returns {Promise<Record<string, unknown>>} The structured output.
   */
  static async call(
    name: string,
    args: Record<string, unknown>,
    options: TestServicesOptions = {},
  ): Promise<Record<string, unknown>> {
    const tool = TestServer.tool(name);
    const result = await tool.invoke(
      args,
      TestServer.services(options),
    );

    expect(
      result.isError,
      TestServer.text(result),
    ).toBeFalsy();
    expect(tool.output.safeParse(result.structuredContent).error).toBeUndefined();
    expect(JSON.parse(TestServer.text(result))).toEqual(result.structuredContent);

    return result.structuredContent as Record<string, unknown>;
  }

  /**
   * Calls a tool directly and asserts it failed.
   *
   * @param {string} name Tool name.
   * @param {Record<string, unknown>} args Tool arguments.
   * @param {TestServicesOptions} [options = {}] Overrides.
   * @returns {Promise<string>} The error message.
   */
  static async callError(
    name: string,
    args: Record<string, unknown>,
    options: TestServicesOptions = {},
  ): Promise<string> {
    const result = await TestServer.tool(name).invoke(
      args,
      TestServer.services(options),
    );

    expect(result.isError).toBe(true);

    return TestServer.text(result);
  }

  /**
   * Finds a registered tool.
   *
   * @param {string} name Tool name.
   * @returns {NhlTool} The tool.
   */
  static tool(name: string): NhlTool {
    const tool = ToolRegistry.all().get(name);
    if (!tool) {
      throw new Error(`No tool named ${name}`);
    }

    return tool;
  }

  /**
   * Text of the first content block.
   *
   * @param {CallToolResult} result Tool result.
   * @returns {string} The text, or an empty string.
   */
  static text(result: CallToolResult): string {
    const first = result.content[0];

    return first?.type === 'text' ? first.text : '';
  }
}
