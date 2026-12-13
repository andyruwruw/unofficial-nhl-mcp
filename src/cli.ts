// Local Imports
import {
  ConfigError,
  Config,
} from './config';
import { NhlServices } from './server/nhl-services';
import { StdioServer } from './server/stdio-server';
import { HttpServer } from './server/http-server';
import { Logger } from './logger';

/**
 * Command-line entry point: stdio by default, HTTP with `--http`.
 */
class Cli {
  /**
   * Parses flags and starts the chosen transport.
   *
   * @param {string[]} args Command-line arguments after the script name.
   * @returns {Promise<void>} Resolves once the server is running.
   */
  static async run(args: string[]): Promise<void> {
    const config = Config.fromEnv();
    const logger = Logger.create(config.logLevel);
    const services = new NhlServices({
      config,
      logger,
    });

    if (args.includes('--http')) {
      await new HttpServer(
        services,
        config,
      ).start();

      return;
    }

    await new StdioServer(services).start();
  }
}

Cli.run(process.argv.slice(2)).catch((error: unknown): void => {
  process.stderr.write(`${error instanceof ConfigError ? error.message : String(error instanceof Error ? error.stack : error)}\n`);
  process.exitCode = 1;
});
