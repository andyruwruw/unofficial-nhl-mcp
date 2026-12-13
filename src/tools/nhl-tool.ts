// Packages
import { z } from 'zod';

// Local Imports
import { ToolErrors } from './tool-errors';
import { ToolCall } from './tool-call';

// Types
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { NhlServices } from '../server/nhl-services';

/**
 * Schema for the notes and freshness fields every tool output may carry. The server instructions explain them once, instead of every tool's schema.
 */
const COMMON_SHAPE = {
  notes: z.array(z.string()).optional(),
  stale: z.literal(true).optional(),
  fetchedAt: z.string().optional(),
};

/**
 * Contract for every MCP tool in this server. Subclasses declare their schemas and implement `execute`; the base class handles registration, output formatting, staleness and errors.
 */
export abstract class NhlTool<I extends z.ZodObject = z.ZodObject, O extends z.ZodObject = z.ZodObject> {
  /**
   * Tool name agents call, in snake_case.
   */
  abstract readonly name: string;

  /**
   * Human-readable title for connector UIs.
   */
  abstract readonly title: string;

  /**
   * What the tool answers, which inputs it takes and which are optional.
   */
  abstract readonly description: string;

  /**
   * Input schema.
   */
  abstract readonly input: I;

  /**
   * Output schema, without the freshness fields.
   */
  abstract readonly output: O;

  /**
   * Strict input and full output schemas, built once on first use.
   */
  private schemas?: {
    input: z.ZodObject;
    output: z.ZodObject;
  };

  /**
   * Does the work.
   *
   * @param {z.infer<I>} input Validated input.
   * @param {ToolCall} call Services and staleness tracking for this call.
   * @returns {Promise<z.infer<O>>} Output matching `output`.
   */
  protected abstract execute(
    input: z.infer<I>,
    call: ToolCall,
  ): Promise<z.infer<O>>;

  /**
   * The schemas as registered: the input made strict so unknown fields are rejected, and the output with the common fields added.
   *
   * @returns {{ input: z.ZodObject, output: z.ZodObject }} The schemas.
   */
  private registered(): { input: z.ZodObject, output: z.ZodObject } {
    this.schemas ??= {
      input: this.input.strict(),
      output: this.output.extend(COMMON_SHAPE),
    };

    return this.schemas;
  }

  /**
   * Registers the tool on an MCP server.
   *
   * @param {McpServer} server Server to register on.
   * @param {NhlServices} services Services passed to every call.
   */
  register(
    server: McpServer,
    services: NhlServices,
  ): void {
    server.registerTool(
      this.name,
      {
        title: this.title,
        description: this.description,
        inputSchema: this.registered().input,
        outputSchema: this.registered().output,
        annotations: {
          title: this.title,
          readOnlyHint: true,
          openWorldHint: true,
        },
      },
      ((args: z.infer<I>): Promise<CallToolResult> => (this.invoke(
        args,
        services,
      ))) as Parameters<McpServer['registerTool']>[2],
    );
  }

  /**
   * Runs the tool and wraps the result for MCP.
   *
   * @param {unknown} args Arguments from the client; validated here as well as by the SDK.
   * @param {NhlServices} services Shared services.
   * @returns {Promise<CallToolResult>} Structured output plus the same JSON as text, or an `isError` result.
   */
  async invoke(
    args: unknown,
    services: NhlServices,
  ): Promise<CallToolResult> {
    const parsed = this.registered().input.safeParse(args ?? {});
    if (!parsed.success) {
      return ToolErrors.result(`Invalid input for ${this.name}: ${z.prettifyError(parsed.error)}`);
    }

    const call = new ToolCall(services);

    try {
      const output = JSON.parse(JSON.stringify({
        ...await this.execute(
          parsed.data as z.infer<I>,
          call,
        ),
        ...call.notes(),
        ...call.freshness(),
      })) as Record<string, unknown>;

      return {
        structuredContent: output,
        content: [
          {
            type: 'text',
            text: JSON.stringify(output),
          },
        ],
      };
    } catch (error) {
      return ToolErrors.fromError(
        this.name,
        error,
        services.logger,
      );
    }
  }
}
