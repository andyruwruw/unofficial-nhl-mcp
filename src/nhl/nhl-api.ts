// Local Imports
import { SchemaParser } from './schema-parser';

// Types
import type {
  NhlResponse,
  NhlClient,
} from './nhl-client';
import type { AppLogger } from '../logger';
import type { Ttl } from './cache-policy';
import type { z } from 'zod';

/**
 * Shared plumbing for the classes that wrap one NHL host.
 */
export abstract class NhlApi {
  /**
   * Creates an API wrapper.
   *
   * @param {NhlClient} client Network client.
   * @param {AppLogger} logger Logger for schema drift warnings.
   */
  constructor(
    protected readonly client: NhlClient,
    protected readonly logger: AppLogger,
  ) {}

  /**
   * Fetches a URL and validates the body.
   *
   * @param {string} url Absolute URL.
   * @param {Ttl} ttl How long the response stays fresh.
   * @param {z.ZodType<T>} schema Expected shape.
   * @param {(body: unknown) => boolean} [immutable] Decides whether the response will never change.
   * @returns {Promise<NhlResponse<T>>} The validated body and its provenance.
   */
  protected async request<T>(
    url: string,
    ttl: Ttl,
    schema: z.ZodType<T>,
    immutable?: (body: unknown) => boolean,
  ): Promise<NhlResponse<T>> {
    const response = await this.client.get({
      url,
      ttl,
      immutable,
    });

    return {
      ...response,
      data: SchemaParser.parse(
        schema,
        response.data,
        url,
        this.logger,
      ),
    };
  }

  /**
   * Encodes one URL path segment.
   *
   * @param {string | number} value Segment value.
   * @returns {string} The encoded segment.
   */
  protected static segment(value: string | number): string {
    return encodeURIComponent(String(value));
  }
}
