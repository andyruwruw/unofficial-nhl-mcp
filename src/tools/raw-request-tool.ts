// Packages
import { z } from 'zod';

// Local Imports
import { ResolveError } from '../resolve/resolve-error';
import { CachePolicy } from '../nhl/cache-policy';
import { NhlTool } from './nhl-tool';

// Types
import type { ToolCall } from './tool-call';

/**
 * Input for `raw_request`.
 */
const Input = z.object({
  url: z.string()
    .min(1)
    .describe('Full https URL on api-web.nhle.com, api.nhle.com or records.nhl.com, e.g. https://api-web.nhle.com/v1/edge/skater-detail/8478402/now.'),
});

/**
 * Output of `raw_request`.
 */
const Output = z.object({
  url: z.string(),
  bytes: z.number(),
  data: z.unknown().describe('The NHL\'s JSON response, unmodified.'),
});

/**
 * Escape hatch: fetches any JSON URL on the two NHL API hosts, unmodified.
 */
export class RawRequestTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Hosts the tool may reach.
   */
  static readonly ALLOWED_HOSTS: ReadonlySet<string> = new Set([
    'api-web.nhle.com',
    'api.nhle.com',
    'records.nhl.com',
  ]);

  /**
   * Largest response returned, in bytes of JSON.
   */
  static readonly MAX_BYTES = 200_000;

  /**
   * Tool name.
   */
  readonly name = 'raw_request';

  /**
   * Tool title.
   */
  readonly title = 'Raw NHL API request';

  /**
   * Tool description.
   */
  readonly description = 'Escape hatch: GET any JSON endpoint on api-web.nhle.com, api.nhle.com or records.nhl.com and return the raw, untrimmed response (max 200 KB). Use only when no other tool covers the data, e.g. team-level NHL Edge data (/v1/edge/team-...), records site milestones (records.nhl.com/site/api/milestone-1000-point-career). Stats REST endpoints return at most 100 rows per request; page with start and limit. Responses are large and unprocessed; prefer the dedicated tools.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Validates the URL and fetches it.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The raw response.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const url = RawRequestTool.validate(input.url);
    const data = call.data(await call.services.client.get({
      url,
      ttl: CachePolicy.SCHEDULE,
    }));
    const bytes = Buffer.byteLength(JSON.stringify(data) ?? '');

    if (bytes > RawRequestTool.MAX_BYTES) {
      throw new ResolveError(`The response is ${Math.round(bytes / 1000)} KB, over the 200 KB limit. Use a narrower endpoint, or a dedicated tool such as get_game.`);
    }

    const page = data as { data?: unknown, total?: unknown };
    if (Array.isArray(page.data) && typeof page.total === 'number') {
      const start = Number(new URL(url).searchParams.get('start') ?? 0) || 0;
      const next = start + page.data.length;

      if (next < page.total) {
        call.note(`This is a partial page: rows ${start + 1} to ${next} of ${page.total}. The stats API returns at most 100 rows per request; for the next page use start=${next}&limit=100.`);
      }
    }

    return {
      url,
      bytes,
      data,
    };
  }

  /**
   * Accepts only plain https URLs on the allowed hosts.
   *
   * @param {string} raw URL from the caller.
   * @returns {string} The normalized URL.
   */
  static validate(raw: string): string {
    let url: URL;

    try {
      url = new URL(raw.trim());
    } catch {
      throw new ResolveError(`"${raw}" is not a valid URL. Pass a full https URL on api-web.nhle.com, api.nhle.com or records.nhl.com.`);
    }

    if (url.protocol !== 'https:'
      || !RawRequestTool.ALLOWED_HOSTS.has(url.hostname)
      || url.port !== ''
      || url.username !== ''
      || url.password !== '') {
      throw new ResolveError('raw_request only reaches https://api-web.nhle.com, https://api.nhle.com and https://records.nhl.com, without a port or credentials.');
    }

    url.hash = '';

    return url.toString();
  }
}
