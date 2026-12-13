// Packages
import { z } from 'zod';

/**
 * Input fields shared across tools, so every tool describes them the same way.
 */
export class ToolInputs {
  /**
   * A calendar date or relative day.
   *
   * @returns {z.ZodOptional<z.ZodString>} Optional date field.
   */
  static date(): z.ZodOptional<z.ZodString> {
    return z.string()
      .describe('Date as YYYY-MM-DD, or "today", "yesterday" or "tomorrow". Defaults to today. Relative days use `timezone`.')
      .optional();
  }

  /**
   * An IANA time zone.
   *
   * @returns {z.ZodOptional<z.ZodString>} Optional time zone field.
   */
  static timezone(): z.ZodOptional<z.ZodString> {
    return z.string()
      .describe('IANA time zone for relative dates and local times, e.g. America/Los_Angeles. Defaults to the server default (America/New_York unless configured).')
      .optional();
  }

  /**
   * A team identifier.
   *
   * @param {string} [purpose = 'Team'] Leading phrase for the description.
   * @returns {z.ZodString} Team field.
   */
  static team(purpose: string = 'Team'): z.ZodString {
    return z.string()
      .min(1)
      .describe(`${purpose}: abbreviation (TOR), full name (Toronto Maple Leafs), city (Toronto), nickname (Maple Leafs, Leafs, Habs) or a historical name (Coyotes).`);
  }

  /**
   * A season identifier.
   *
   * @returns {z.ZodOptional<z.ZodString>} Optional season field.
   */
  static season(): z.ZodOptional<z.ZodString> {
    return z.string()
      .describe('Season as 2025-26, 20252026, or 2025 (the season starting in 2025). Defaults to the current season.')
      .optional();
  }

  /**
   * A player identifier.
   *
   * @returns {z.ZodString} Player field.
   */
  static player(): z.ZodString {
    return z.string()
      .min(1)
      .describe('Player name (Connor McDavid, or a unique last name such as McDavid) or 7-digit NHL player ID.');
  }

  /**
   * Regular season or playoffs.
   *
   * @returns {z.ZodDefault<z.ZodEnum<{ regular: 'regular', playoffs: 'playoffs' }>>} Game type field defaulting to regular.
   */
  static gameType(): z.ZodDefault<z.ZodEnum<{ regular: 'regular', playoffs: 'playoffs' }>> {
    return z.enum([
      'regular',
      'playoffs',
    ])
      .default('regular')
      .describe('Regular season or playoffs. Defaults to regular.');
  }

  /**
   * Maps the game type input to the NHL code.
   *
   * @param {'regular' | 'playoffs'} gameType Input value.
   * @returns {2 | 3} NHL game type code.
   */
  static gameTypeCode(gameType: 'regular' | 'playoffs'): 2 | 3 {
    return gameType === 'playoffs' ? 3 : 2;
  }
}
