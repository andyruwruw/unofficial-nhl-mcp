// Packages
import { z } from 'zod';

/**
 * A string the NHL localizes, e.g. `{ default: 'Montréal', fr: 'Montréal' }`.
 */
export const LocalizedStringSchema = z.looseObject({
  default: z.string(),
});

/**
 * A localized string.
 */
export type LocalizedString = z.infer<typeof LocalizedStringSchema>;

/**
 * Which period a play or goal happened in.
 */
export const PeriodDescriptorSchema = z.looseObject({
  number: z.number(),
  periodType: z.string(),
});

/**
 * A period descriptor.
 */
export type PeriodDescriptor = z.infer<typeof PeriodDescriptorSchema>;

/**
 * A team as it appears inside a game listing.
 */
export const GameTeamSchema = z.looseObject({
  id: z.number(),
  abbrev: z.string(),
  name: LocalizedStringSchema.optional(),
  commonName: LocalizedStringSchema.optional(),
  placeName: LocalizedStringSchema.optional(),
  score: z.number().optional(),
  sog: z.number().optional(),
});

/**
 * A team inside a game listing.
 */
export type GameTeam = z.infer<typeof GameTeamSchema>;

/**
 * Game clock for games in progress.
 */
export const ClockSchema = z.looseObject({
  timeRemaining: z.string(),
  running: z.boolean(),
  inIntermission: z.boolean(),
});

/**
 * A game clock.
 */
export type Clock = z.infer<typeof ClockSchema>;

/**
 * A list response from the stats REST API.
 */
export const StatsListSchema = z.looseObject({
  data: z.array(z.record(
    z.string(),
    z.unknown(),
  )),
  total: z.number(),
});

/**
 * A stats REST list response.
 */
export type StatsList = z.infer<typeof StatsListSchema>;
