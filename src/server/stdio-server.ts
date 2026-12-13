// Packages
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

// Local Imports
import { McpServerFactory } from './mcp-server-factory';

// Types
import type { NhlServices } from './nhl-services';

/**
 * Serves MCP over stdin and stdout for local agents.
 */
export class StdioServer {
  /**
   * Creates a stdio server.
   *
   * @param {NhlServices} services Shared services.
   */
  constructor(private readonly services: NhlServices) {}

  /**
   * Connects to stdio and serves until the client disconnects.
   *
   * @returns {Promise<void>} Resolves once connected.
   */
  async start(): Promise<void> {
    const server = McpServerFactory.create(this.services);

    await server.connect(new StdioServerTransport());
    this.services.logger.info('serving MCP over stdio');
  }
}
