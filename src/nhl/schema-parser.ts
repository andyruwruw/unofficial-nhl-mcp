// Types
import type { AppLogger } from '../logger';
import type { z } from 'zod';

/**
 * Validates upstream bodies without failing on drift.
 */
export class SchemaParser {
  /**
   * Results by body and schema. Cache hits return the same body object, so each cached body is validated once instead of on every request.
   */
  private static readonly parsed = new WeakMap<object, WeakMap<z.ZodType, unknown>>();

  /**
   * Parses a body against a schema, reusing an earlier result for the same body object. On mismatch it logs a warning and returns the body as is, so tools can still use the parts that are there.
   *
   * @param {z.ZodType<T>} schema Expected shape of the fields we depend on.
   * @param {unknown} body Parsed JSON from the NHL.
   * @param {string} url URL the body came from, for the warning.
   * @param {AppLogger} logger Where to report drift.
   * @returns {T} The validated body, or the raw body when validation failed.
   */
  static parse<T>(
    schema: z.ZodType<T>,
    body: unknown,
    url: string,
    logger: AppLogger,
  ): T {
    if (body === null || typeof body !== 'object') {
      return SchemaParser.validate(
        schema,
        body,
        url,
        logger,
      );
    }

    let bySchema = SchemaParser.parsed.get(body);
    if (!bySchema) {
      bySchema = new WeakMap();
      SchemaParser.parsed.set(
        body,
        bySchema,
      );
    }

    if (bySchema.has(schema)) {
      return bySchema.get(schema) as T;
    }

    const value = SchemaParser.validate(
      schema,
      body,
      url,
      logger,
    );

    bySchema.set(
      schema,
      value,
    );

    return value;
  }

  /**
   * Validates once, logging drift.
   *
   * @param {z.ZodType<T>} schema Expected shape.
   * @param {unknown} body Body to check.
   * @param {string} url URL the body came from.
   * @param {AppLogger} logger Where to report drift.
   * @returns {T} The validated body, or the raw body when validation failed.
   */
  private static validate<T>(
    schema: z.ZodType<T>,
    body: unknown,
    url: string,
    logger: AppLogger,
  ): T {
    const result = schema.safeParse(body);
    if (result.success) {
      return result.data;
    }

    logger.warn(
      {
        url,
        issues: result.error.issues.slice(
          0,
          5,
        ).map((issue: z.core.$ZodIssue): string => (`${issue.path.join('.')}: ${issue.message}`)),
      },
      'nhl response did not match the expected schema',
    );

    return body as T;
  }
}
