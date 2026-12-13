// Packages
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

// Local Imports
import { ToolRegistry } from '../tools/tool-registry';
import { Version } from '../version';

// Types
import type { NhlServices } from './nhl-services';

/**
 * Builds configured MCP servers. Both transports use this.
 */
export class McpServerFactory {
  /**
   * Guidance sent to clients during initialization.
   */
  static readonly INSTRUCTIONS = 'Unofficial NHL data from the NHL\'s own public endpoints (not affiliated with the NHL). Tools accept team names, nicknames or abbreviations and player names, so you rarely need IDs. Dates accept YYYY-MM-DD or today/yesterday/tomorrow. Times come back in UTC and in the requested time zone. Outputs may carry "notes" with caveats, such as why a result is empty or which inputs were ignored; pass them on when relevant. If an output has "stale": true, the NHL was unreachable and the data is from "fetchedAt". Injuries (get_injuries) and news (get_news) come from ESPN, and advanced stats and season line combinations (get_advanced_stats) from MoneyPuck.com, which should be credited when shown. There is no data on transactions beyond news headlines, projected starting goalies or tonight\'s line combinations. For those, or when a player is missing games without a stated reason, search the web (team sites, NHL.com news, beat reporters) if you have a web search tool, instead of telling the user to look it up.';

  /**
   * Creates a server with every tool registered.
   *
   * @param {NhlServices} services Shared services.
   * @param {ToolRegistry} [registry] Tools to expose; defaults to every tool not listed in `DISABLED_TOOLS`.
   * @returns {McpServer} The server, not yet connected to a transport.
   */
  static create(
    services: NhlServices,
    registry: ToolRegistry = ToolRegistry.all().without(services.config.disabledTools),
  ): McpServer {
    const server = new McpServer(
      {
        name: Version.NAME,
        title: 'Unofficial NHL',
        version: Version.VERSION,
      },
      {
        instructions: McpServerFactory.INSTRUCTIONS,
      },
    );

    registry.register(
      server,
      services,
    );

    return server;
  }
}
