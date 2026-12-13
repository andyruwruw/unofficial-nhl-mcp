// Packages
import { z } from 'zod';

// Local Imports
import { CachePolicy } from '../nhl/cache-policy';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type {
  OddsResponse,
  OddsPrice,
} from '../nhl/schemas/league-schemas';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_betting_odds`.
 */
const Input = z.object({
  team: ToolInputs.team('Only this team\'s game').optional(),
  country: z.string()
    .regex(/^[A-Za-z]{2}$/)
    .default('US')
    .describe('Two-letter country code for the NHL\'s betting partner there, e.g. US (default) or CA. The sportsbook differs by country.'),
  timezone: ToolInputs.timezone(),
});

/**
 * A price on one side of a market.
 */
const Price = z.object({
  line: z.number()
    .optional()
    .describe('Puck line spread or total goals, e.g. -1.5 or 6.5.'),
  odds: z.number().describe('American odds: -150 risks 150 to win 100; +130 wins 130 on 100.'),
  impliedProbability: z.number().describe('Win chance the odds imply, 0 to 1, including the sportsbook margin.'),
});

/**
 * One team's prices.
 */
const TeamOdds = z.object({
  team: z.string(),
  moneyline: Price.optional(),
  regulationMoneyline: Price.optional().describe('Three-way market: win in regulation (a tie in regulation loses).'),
  puckLines: z.array(Price),
});

/**
 * Output of `get_betting_odds`.
 */
const Output = z.object({
  sportsbook: z.string().optional(),
  country: z.string(),
  oddsDate: z.string().optional(),
  lastUpdated: z.string().optional(),
  games: z.array(z.object({
    gameId: z.number(),
    startTime: z.object({
      utc: z.string(),
      local: z.string(),
      timezone: z.string(),
    }),
    started: z.boolean().describe('True when the game has begun, so these are live odds.'),
    away: TeamOdds,
    home: TeamOdds,
    regulationDraw: Price.optional(),
    totals: z.array(z.object({
      side: z.enum([
        'over',
        'under',
      ]),
      goals: z.number(),
      odds: z.number(),
      impliedProbability: z.number(),
    })),
  })),
});

/**
 * Betting odds for upcoming and live games from the NHL's partner sportsbook.
 */
export class GetBettingOddsTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_betting_odds';

  /**
   * Tool title.
   */
  readonly title = 'Betting odds';

  /**
   * Tool description.
   */
  readonly description = 'Current betting odds for today\'s and upcoming NHL games from the NHL\'s official partner sportsbook (DraftKings in the US, others elsewhere): moneyline, three-way regulation line, puck lines and over/under totals, as American odds with implied probabilities. Games already under way show live odds. Use for "who is favored tonight", "what is the over/under for the Leafs game". Optional: team, country, timezone. Odds change constantly.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches and groups the odds.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} Odds by game.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      dates,
      teams,
      web,
    } = call.services;
    const team = input.team ? await teams.resolve(input.team) : undefined;
    const timezone = dates.zone(input.timezone);
    const country = input.country.toUpperCase();
    const response = call.data(await web.odds(country));
    const now = dates.now().getTime();
    const listed = response.games.filter((game: OddsResponse['games'][number]): boolean => (!team || game.awayTeam.abbrev === team.abbrev || game.homeTeam.abbrev === team.abbrev));
    const states = await Promise.all(listed.map(async (game: OddsResponse['games'][number]): Promise<string | undefined> => (Date.parse(game.startTimeUTC) <= now ? call.data(await web.gameLanding(game.gameId)).gameState : undefined)));
    const games = listed.filter((_game: OddsResponse['games'][number], index: number): boolean => (!CachePolicy.FINAL_STATES.has(states[index] ?? '')));

    if (games.length < listed.length) {
      call.note(`Left out ${listed.length - games.length} finished game(s); the sportsbook still lists their last in-game odds.`);
    }

    if (!games.length) {
      call.note(team ? `The sportsbook has no odds for an upcoming ${team.abbrev} game right now. Odds usually appear a day or two before a game.` : 'The sportsbook has no odds for upcoming NHL games right now.');
    }

    return {
      sportsbook: response.bettingPartner?.name,
      country,
      oddsDate: response.currentOddsDate,
      lastUpdated: response.lastUpdatedUTC,
      games: games.map((game: OddsResponse['games'][number]): z.infer<typeof Output>['games'][number] => {
        const all = [
          ...game.awayTeam.odds,
          ...game.homeTeam.odds,
        ];
        const draw = all.find((price: OddsPrice): boolean => (price.description === 'MONEY_LINE_3_WAY' && price.qualifier === 'Draw'));

        return {
          gameId: game.gameId,
          startTime: dates.zoned(
            game.startTimeUTC,
            timezone,
          ),
          started: Date.parse(game.startTimeUTC) <= now,
          away: GetBettingOddsTool.team(
            game.awayTeam.abbrev,
            game.awayTeam.odds,
          ),
          home: GetBettingOddsTool.team(
            game.homeTeam.abbrev,
            game.homeTeam.odds,
          ),
          regulationDraw: draw ? GetBettingOddsTool.price(draw) : undefined,
          totals: all.filter((price: OddsPrice): boolean => (price.description === 'OVER_UNDER' && /^[OU]\d/.test(price.qualifier ?? '')))
            .map((price: OddsPrice): z.infer<typeof Output>['games'][number]['totals'][number] => ({
              side: price.qualifier!.startsWith('O') ? 'over' : 'under',
              goals: Number(price.qualifier!.slice(1)),
              odds: price.value,
              impliedProbability: GetBettingOddsTool.implied(price.value),
            }))
            .sort((a: { goals: number, side: string }, b: { goals: number, side: string }): number => (a.goals - b.goals || a.side.localeCompare(b.side))),
        };
      }),
    };
  }

  /**
   * One team's prices.
   *
   * @param {string} abbrev Team abbreviation.
   * @param {OddsPrice[]} prices The team's prices.
   * @returns {z.infer<typeof TeamOdds>} Grouped prices.
   */
  private static team(
    abbrev: string,
    prices: OddsPrice[],
  ): z.infer<typeof TeamOdds> {
    const find = (description: string): OddsPrice | undefined => (prices.find((price: OddsPrice): boolean => (price.description === description && !price.qualifier)));
    const moneyline = find('MONEY_LINE_2_WAY');
    const regulation = find('MONEY_LINE_3_WAY');

    return {
      team: abbrev,
      moneyline: moneyline ? GetBettingOddsTool.price(moneyline) : undefined,
      regulationMoneyline: regulation ? GetBettingOddsTool.price(regulation) : undefined,
      puckLines: prices.filter((price: OddsPrice): boolean => (price.description === 'PUCK_LINE'))
        .map((price: OddsPrice): z.infer<typeof Price> => (GetBettingOddsTool.price(price)))
        .sort((a: z.infer<typeof Price>, b: z.infer<typeof Price>): number => ((a.line ?? 0) - (b.line ?? 0))),
    };
  }

  /**
   * One price with its implied probability.
   *
   * @param {OddsPrice} price NHL price.
   * @returns {z.infer<typeof Price>} The price.
   */
  private static price(price: OddsPrice): z.infer<typeof Price> {
    const line = Number(price.qualifier);

    return {
      line: price.qualifier && Number.isFinite(line) ? line : undefined,
      odds: price.value,
      impliedProbability: GetBettingOddsTool.implied(price.value),
    };
  }

  /**
   * Win probability implied by American odds.
   *
   * @param {number} odds American odds.
   * @returns {number} Probability, 0 to 1.
   */
  static implied(odds: number): number {
    return StatFormat.round(odds < 0 ? -odds / (-odds + 100) : 100 / (odds + 100))!;
  }
}
