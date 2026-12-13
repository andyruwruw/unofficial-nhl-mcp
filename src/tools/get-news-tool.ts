// Packages
import { z } from 'zod';

// Local Imports
import { ResolveError } from '../resolve/resolve-error';
import { ToolInputs } from './format/tool-inputs';
import { HtmlText } from './format/html-text';
import { NhlTool } from './nhl-tool';

// Types
import type { EspnArticle } from '../nhl/schemas/espn-schemas';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_news`.
 */
const Input = z.object({
  team: ToolInputs.team('Only news about this team').optional(),
  limit: z.number()
    .int()
    .min(1)
    .max(50)
    .default(10)
    .describe('Most articles to return, 1 to 50. Default 10.'),
  includeVideo: z.boolean()
    .default(false)
    .describe('Include video highlight posts. Default false.'),
});

/**
 * Output of `get_news`.
 */
const Output = z.object({
  source: z.string(),
  articles: z.array(z.object({
    headline: z.string(),
    description: z.string().optional(),
    published: z.string(),
    type: z.string().optional(),
    url: z.string().optional(),
    teams: z.array(z.string()),
    players: z.array(z.string()),
  })),
});

/**
 * Recent NHL news from ESPN.
 */
export class GetNewsTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_news';

  /**
   * Tool title.
   */
  readonly title = 'NHL news';

  /**
   * Tool description.
   */
  readonly description = 'Recent NHL news headlines from ESPN, newest first: game recaps, injuries, trades, signings and features, each with a short description, link, and the teams and players involved. Use for "any Leafs news", "what happened around the league today". Optional: team, limit, includeVideo. For deeper coverage, search the web.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches and trims the news.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The articles.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      espn,
      teams,
    } = call.services;
    const team = input.team ? await teams.resolve(input.team) : undefined;
    let espnTeam: string | undefined;

    if (team) {
      for (const entry of call.data(await espn.teams()).sports[0]?.leagues[0]?.teams ?? []) {
        const resolved = await teams.resolve(entry.team.displayName).catch((): undefined => (undefined));

        if (resolved?.abbrev === team.abbrev) {
          espnTeam = entry.team.id;
          break;
        }
      }

      if (!espnTeam) {
        throw new ResolveError(`ESPN has no news feed for ${team.abbrev}.`);
      }
    }

    const news = call.data(await espn.news(
      Math.min(
        50,
        input.limit * 2,
      ),
      espnTeam,
    ));
    const articles = news.articles.filter((article: EspnArticle): boolean => (input.includeVideo || article.type !== 'Media'))
      .slice(
        0,
        input.limit,
      );

    if (!articles.length) {
      call.note(`ESPN has no recent NHL news${team ? ` for ${team.abbrev}` : ''}.`);
    }

    return {
      source: 'ESPN',
      articles: articles.map((article: EspnArticle): z.infer<typeof Output>['articles'][number] => ({
        headline: article.headline,
        description: article.description?.replace(
          HtmlText.LEADING_DASHES,
          '',
        ),
        published: article.published,
        type: article.type,
        url: article.links?.web?.href,
        teams: GetNewsTool.tagged(
          article,
          'team',
        ).filter((_: string, index: number, all: string[]): boolean => (all.length <= GetNewsTool.MAX_TEAMS)),
        players: GetNewsTool.tagged(
          article,
          'athlete',
        ),
      })),
    };
  }

  /**
   * Most teams listed for one article; league-wide pieces tag every team.
   */
  private static readonly MAX_TEAMS = 4;

  /**
   * Names tagged on an article.
   *
   * @param {EspnArticle} article Article.
   * @param {string} type Category type, team or athlete.
   * @returns {string[]} The names.
   */
  private static tagged(
    article: EspnArticle,
    type: string,
  ): string[] {
    return [...new Set(article.categories.filter((category: EspnArticle['categories'][number]): boolean => (category.type === type && Boolean(category.description)))
      .map((category: EspnArticle['categories'][number]): string => (category.description!)))];
  }
}
