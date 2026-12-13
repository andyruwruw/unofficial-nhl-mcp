// Packages
import pino from 'pino';

// Types
import type { LogLevel } from './config';

/**
 * Structured logger used across the server.
 */
export type AppLogger = pino.Logger;

/**
 * Builds pino loggers that never write to stdout, since stdout carries the MCP protocol in stdio mode.
 */
export class Logger {
  /**
   * File descriptor for stderr.
   */
  private static readonly STDERR = 2;

  /**
   * Creates a logger writing JSON lines to stderr.
   *
   * @param {LogLevel} level Minimum level to write.
   * @returns {AppLogger} The configured logger.
   */
  static create(level: LogLevel): AppLogger {
    return pino(
      {
        name: 'unofficial-nhl-mcp',
        level,
      },
      pino.destination(Logger.STDERR),
    );
  }

  /**
   * Creates a logger that discards everything, for tests.
   *
   * @returns {AppLogger} A silent logger.
   */
  static silent(): AppLogger {
    return pino({
      level: 'silent',
    });
  }
}
