// Local Imports
import { GetFranchiseHistoryTool } from './get-franchise-history-tool';
import { GetPlayerTrackingTool } from './get-player-tracking-tool';
import { GetAdvancedStatsTool } from './get-advanced-stats-tool';
import { GetLeagueLeadersTool } from './get-league-leaders-tool';
import { GetBettingOddsTool } from './get-betting-odds-tool';
import { GetPlayoffBracketTool } from './get-playoff-bracket-tool';
import { GetGameShiftsTool } from './get-game-shifts-tool';
import { GetInjuriesTool } from './get-injuries-tool';
import { GetAwardsTool } from './get-awards-tool';
import { GetNewsTool } from './get-news-tool';
import { GetPlayerGameLogTool } from './get-player-game-log-tool';
import { GetTeamScheduleTool } from './get-team-schedule-tool';
import { GetStatLeadersTool } from './get-stat-leaders-tool';
import { GetTeamRosterTool } from './get-team-roster-tool';
import { SearchPlayersTool } from './search-players-tool';
import { GetStandingsTool } from './get-standings-tool';
import { GetTeamStatsTool } from './get-team-stats-tool';
import { GetScheduleTool } from './get-schedule-tool';
import { RawRequestTool } from './raw-request-tool';
import { GetScoresTool } from './get-scores-tool';
import { GetPlayerTool } from './get-player-tool';
import { GetDraftTool } from './get-draft-tool';
import { GetGameTool } from './get-game-tool';

// Types
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { NhlServices } from '../server/nhl-services';
import type { NhlTool } from './nhl-tool';

/**
 * The set of tools the server exposes.
 */
export class ToolRegistry {
  /**
   * Creates a registry.
   *
   * @param {NhlTool[]} tools Tools to expose.
   */
  constructor(readonly tools: NhlTool[]) {}

  /**
   * The registry with every tool.
   *
   * @returns {ToolRegistry} All tools.
   */
  static all(): ToolRegistry {
    return new ToolRegistry([
      new GetScoresTool(),
      new GetScheduleTool(),
      new GetGameTool(),
      new GetGameShiftsTool(),
      new GetBettingOddsTool(),
      new GetStandingsTool(),
      new GetPlayoffBracketTool(),
      new SearchPlayersTool(),
      new GetPlayerTool(),
      new GetPlayerGameLogTool(),
      new GetPlayerTrackingTool(),
      new GetInjuriesTool(),
      new GetTeamRosterTool(),
      new GetTeamScheduleTool(),
      new GetTeamStatsTool(),
      new GetStatLeadersTool(),
      new GetLeagueLeadersTool(),
      new GetAdvancedStatsTool(),
      new GetDraftTool(),
      new GetFranchiseHistoryTool(),
      new GetAwardsTool(),
      new GetNewsTool(),
      new RawRequestTool(),
    ]);
  }

  /**
   * A registry without the named tools.
   *
   * @param {string[]} names Tool names to leave out.
   * @returns {ToolRegistry} The remaining tools.
   */
  without(names: string[]): ToolRegistry {
    return new ToolRegistry(this.tools.filter((tool: NhlTool): boolean => (!names.includes(tool.name))));
  }

  /**
   * Finds a tool by name.
   *
   * @param {string} name Tool name.
   * @returns {NhlTool | undefined} The tool, if registered.
   */
  get(name: string): NhlTool | undefined {
    return this.tools.find((tool: NhlTool): boolean => (tool.name === name));
  }

  /**
   * Registers every tool on a server.
   *
   * @param {McpServer} server Server to register on.
   * @param {NhlServices} services Services passed to every call.
   */
  register(
    server: McpServer,
    services: NhlServices,
  ): void {
    for (const tool of this.tools) {
      tool.register(
        server,
        services,
      );
    }
  }
}
