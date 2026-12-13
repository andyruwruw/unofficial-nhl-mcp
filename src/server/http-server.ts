// Packages
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import express from 'express';

// Local Imports
import { ToolRegistry } from '../tools/tool-registry';
import { McpServerFactory } from './mcp-server-factory';
import { RateLimiter } from './rate-limiter';
import { Version } from '../version';

// Types
import type {
  NextFunction,
  Express,
  Response,
  Request,
} from 'express';
import type { Server } from 'node:http';
import type { NhlServices } from './nhl-services';
import type { AppConfig } from '../config';

/**
 * Serves MCP over stateless Streamable HTTP at `/mcp`, plus `/healthz`.
 */
export class HttpServer {
  /**
   * Header Cloudflare sets to the real client IP.
   */
  static readonly CLIENT_IP_HEADER = 'cf-connecting-ip';

  /**
   * Per-IP limiter for `/mcp`.
   */
  private readonly limiter: RateLimiter;

  /**
   * Tools, built once and shared by the per-request MCP servers.
   */
  private readonly registry: ToolRegistry;

  /**
   * Creates an HTTP server.
   *
   * @param {NhlServices} services Shared services.
   * @param {AppConfig} config Port and rate limit.
   * @param {() => number} [now = Date.now] Clock for the rate limiter.
   */
  constructor(
    private readonly services: NhlServices,
    private readonly config: AppConfig,
    now: () => number = Date.now,
  ) {
    this.limiter = new RateLimiter(
      config.rateLimitPerMinute,
      now,
    );
    this.registry = ToolRegistry.all().without(config.disabledTools);
  }

  /**
   * Builds the Express app.
   *
   * @returns {Express} The app, not yet listening.
   */
  app(): Express {
    const app = express();

    app.disable('x-powered-by');

    app.get(
      '/healthz',
      (_req: Request, res: Response): void => {
        res.json({
          status: 'ok',
          name: Version.NAME,
          version: Version.VERSION,
        });
      },
    );

    app.post(
      '/mcp',
      (req: Request, res: Response, next: NextFunction): void => (this.rateLimit(
        req,
        res,
        next,
      )),
      express.json({
        limit: '1mb',
      }),
      (req: Request, res: Response): Promise<void> => (this.handleMcp(
        req,
        res,
      )),
    );

    app.all(
      '/mcp',
      (_req: Request, res: Response): void => {
        res.status(405)
          .set(
            'Allow',
            'POST',
          )
          .json(HttpServer.rpcError(
            -32000,
            'Method not allowed. This server is stateless; send JSON-RPC requests with POST.',
          ));
      },
    );

    return app;
  }

  /**
   * Listens on the configured port and shuts down cleanly on SIGTERM and SIGINT.
   *
   * @returns {Promise<Server>} The listening server.
   */
  async start(): Promise<Server> {
    const server = await new Promise<Server>((resolve: (server: Server) => void): void => {
      const listening = this.app().listen(
        this.config.port,
        (): void => {
          resolve(listening);
        },
      );
    });

    this.services.logger.info(
      {
        port: this.config.port,
      },
      'serving MCP over HTTP at /mcp',
    );

    for (const signal of [
      'SIGTERM',
      'SIGINT',
    ] as const) {
      process.once(
        signal,
        (): void => {
          this.services.logger.info(
            {
              signal,
            },
            'shutting down',
          );
          server.close((): void => {
            process.exit(0);
          });
          server.closeIdleConnections();
        },
      );
    }

    return server;
  }

  /**
   * Rejects clients over their per-minute budget with 429.
   *
   * @param {Request} req Incoming request.
   * @param {Response} res Response.
   * @param {NextFunction} next Continues to the handler.
   */
  private rateLimit(
    req: Request,
    res: Response,
    next: NextFunction,
  ): void {
    const decision = this.limiter.take(HttpServer.clientIp(req));
    if (decision.allowed) {
      next();

      return;
    }

    res.status(429)
      .set(
        'Retry-After',
        String(decision.retryAfterSeconds),
      )
      .json(HttpServer.rpcError(
        -32000,
        `Rate limit exceeded: ${this.config.rateLimitPerMinute} requests per minute. Retry in ${decision.retryAfterSeconds} s.`,
      ));
  }

  /**
   * Handles one MCP request with a fresh server and transport, as the stateless mode requires.
   *
   * @param {Request} req Incoming request with a parsed JSON body.
   * @param {Response} res Response.
   * @returns {Promise<void>} Resolves once the response is handled.
   */
  private async handleMcp(
    req: Request,
    res: Response,
  ): Promise<void> {
    const server = McpServerFactory.create(
      this.services,
      this.registry,
    );
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    res.on(
      'close',
      (): void => {
        void transport.close();
        void server.close();
      },
    );

    try {
      await server.connect(transport);
      await transport.handleRequest(
        req,
        res,
        req.body,
      );
    } catch (error) {
      this.services.logger.error(
        {
          err: error,
        },
        'mcp request failed',
      );

      if (!res.headersSent) {
        res.status(500).json(HttpServer.rpcError(
          -32603,
          'Internal server error',
        ));
      }
    }
  }

  /**
   * The client's IP. Cloudflare's header is trusted only when the request comes from a private or loopback address, such as a cloudflared container, so a client reaching the server directly can't pick its own rate-limit key.
   *
   * @param {Request} req Incoming request.
   * @returns {string} Client IP, or `unknown`.
   */
  static clientIp(req: Request): string {
    const peer = req.socket.remoteAddress;
    const header = req.header(HttpServer.CLIENT_IP_HEADER)?.trim();

    return (header && HttpServer.isPrivate(peer) ? header : peer) || 'unknown';
  }

  /**
   * Whether an address is loopback or on a private network.
   *
   * @param {string | undefined} address Socket address.
   * @returns {boolean} True for 127/8, 10/8, 172.16/12, 192.168/16, ::1 and fc00::/7.
   */
  static isPrivate(address: string | undefined): boolean {
    if (!address) {
      return false;
    }

    const ip = address.replace(
      /^::ffff:/i,
      '',
    );
    const [a, b] = ip.split('.').map(Number);

    return ip === '::1'
      || /^f[cd]/i.test(ip)
      || a === 10
      || a === 127
      || (a === 172 && b !== undefined && b >= 16 && b <= 31)
      || (a === 192 && b === 168);
  }

  /**
   * Builds a JSON-RPC error body.
   *
   * @param {number} code JSON-RPC error code.
   * @param {string} message Error message.
   * @returns {object} The error body.
   */
  private static rpcError(
    code: number,
    message: string,
  ): object {
    return {
      jsonrpc: '2.0',
      error: {
        code,
        message,
      },
      id: null,
    };
  }
}
