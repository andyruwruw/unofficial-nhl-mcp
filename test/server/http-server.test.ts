// Packages
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import {
  afterEach,
  describe,
  expect,
  it,
} from 'vitest';

// Local Imports
import { HttpServer } from '../../src/server/http-server';
import { TestServer } from '../support/test-server';
import { Config } from '../../src/config';

// Types
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

/**
 * A minimal JSON-RPC request body.
 */
const PING = {
  jsonrpc: '2.0',
  id: 1,
  method: 'ping',
};

/**
 * Headers the Streamable HTTP transport requires on POST.
 */
const MCP_HEADERS = {
  'Content-Type': 'application/json',
  'Accept': 'application/json, text/event-stream',
};

describe(
  'HttpServer',
  (): void => {
    let server: Server | undefined;

    afterEach(async (): Promise<void> => {
      await new Promise<void>((resolve: () => void): void => {
        if (!server) {
          resolve();

          return;
        }

        server.close((): void => {
          resolve();
        });
        server.closeAllConnections();
      });
      server = undefined;
    });

    /**
     * Starts the app on a random port.
     *
     * @param {number} [rateLimit = 60] Requests per minute per IP.
     * @returns {Promise<string>} Base URL.
     */
    const listen = async (rateLimit: number = 60): Promise<string> => {
      const http = new HttpServer(
        TestServer.services(),
        Config.fromEnv({
          RATE_LIMIT_PER_MIN: String(rateLimit),
        }),
      );

      server = await new Promise<Server>((resolve: (value: Server) => void): void => {
        const listening = http.app().listen(
          0,
          (): void => {
            resolve(listening);
          },
        );
      });

      return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    };

    it(
      'answers health checks',
      async (): Promise<void> => {
        const base = await listen();
        const response = await fetch(`${base}/healthz`);

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
          status: 'ok',
          name: 'unofficial-nhl-mcp',
        });
      },
    );

    it(
      'serves MCP to an SDK client over HTTP',
      async (): Promise<void> => {
        const base = await listen();
        const client = new Client({
          name: 'http-test',
          version: '1.0.0',
        });

        await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));

        const { tools } = await client.listTools();
        const result = await client.callTool({
          name: 'get_scores',
          arguments: {
            date: '2026-12-08',
            team: 'MTL',
          },
        });

        expect(tools).toHaveLength(23);
        expect(result.isError).toBeFalsy();
        expect((result.structuredContent as { games: unknown[] }).games).toHaveLength(1);
        await client.close();
      },
    );

    it(
      'rejects GET on /mcp since the server is stateless',
      async (): Promise<void> => {
        const base = await listen();
        const response = await fetch(`${base}/mcp`);

        expect(response.status).toBe(405);
        expect(response.headers.get('Allow')).toBe('POST');
      },
    );

    it(
      'rate limits per Cloudflare client IP',
      async (): Promise<void> => {
        const base = await listen(2);

        /**
         * Sends a ping as a given client IP.
         *
         * @param {string} ip Value for CF-Connecting-IP.
         * @returns {Promise<Response>} The response.
         */
        const ping = (ip: string): Promise<Response> => (fetch(
          `${base}/mcp`,
          {
            method: 'POST',
            headers: {
              ...MCP_HEADERS,
              'CF-Connecting-IP': ip,
            },
            body: JSON.stringify(PING),
          },
        ));

        expect((await ping('203.0.113.1')).status).toBe(200);
        expect((await ping('203.0.113.1')).status).toBe(200);

        const limited = await ping('203.0.113.1');

        expect(limited.status).toBe(429);
        expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0);
        expect((await ping('203.0.113.2')).status).toBe(200);
      },
    );

    it(
      'trusts the Cloudflare header only from private or loopback peers',
      (): void => {
        /**
         * A request from a peer with a header value.
         *
         * @param {string} peer Socket address.
         * @param {string} header CF-Connecting-IP value.
         * @returns {Parameters<typeof HttpServer.clientIp>[0]} The request.
         */
        const request = (peer: string, header: string): Parameters<typeof HttpServer.clientIp>[0] => ({
          socket: {
            remoteAddress: peer,
          },
          header: (): string => (header),
        }) as unknown as Parameters<typeof HttpServer.clientIp>[0];

        expect(HttpServer.clientIp(request(
          '172.18.0.3',
          '203.0.113.9',
        ))).toBe('203.0.113.9');
        expect(HttpServer.clientIp(request(
          '::ffff:127.0.0.1',
          '203.0.113.9',
        ))).toBe('203.0.113.9');
        expect(HttpServer.clientIp(request(
          '198.51.100.7',
          '203.0.113.9',
        ))).toBe('198.51.100.7');
        expect(HttpServer.isPrivate('172.32.0.1')).toBe(false);
      },
    );
  },
);
