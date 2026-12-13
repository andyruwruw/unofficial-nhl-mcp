// Packages
import { z } from 'zod';

// Local Imports
import { LocalizedStringSchema } from './common-schemas';
import { GameSummarySchema } from './game-schemas';

/**
 * A player on a team roster.
 */
export const RosterPlayerSchema = z.looseObject({
  id: z.number(),
  firstName: LocalizedStringSchema,
  lastName: LocalizedStringSchema,
  sweaterNumber: z.number().optional(),
  positionCode: z.string(),
  shootsCatches: z.string().optional(),
  heightInInches: z.number().optional(),
  weightInPounds: z.number().optional(),
  birthDate: z.string().optional(),
  birthCity: LocalizedStringSchema.optional(),
  birthCountry: z.string().optional(),
});

/**
 * A roster player.
 */
export type RosterPlayer = z.infer<typeof RosterPlayerSchema>;

/**
 * Response of `/v1/roster/{team}/{season}`.
 */
export const RosterResponseSchema = z.looseObject({
  forwards: z.array(RosterPlayerSchema),
  defensemen: z.array(RosterPlayerSchema),
  goalies: z.array(RosterPlayerSchema),
});

/**
 * Roster data.
 */
export type RosterResponse = z.infer<typeof RosterResponseSchema>;

/**
 * Response of the `/v1/club-schedule*` endpoints.
 */
export const ClubScheduleResponseSchema = z.looseObject({
  clubTimezone: z.string().optional(),
  games: z.array(GameSummarySchema),
});

/**
 * Club schedule data.
 */
export type ClubScheduleResponse = z.infer<typeof ClubScheduleResponseSchema>;

/**
 * A skater's season line in club stats.
 */
export const ClubSkaterSchema = z.looseObject({
  playerId: z.number(),
  firstName: LocalizedStringSchema,
  lastName: LocalizedStringSchema,
  positionCode: z.string(),
  gamesPlayed: z.number(),
  goals: z.number(),
  assists: z.number(),
  points: z.number(),
  plusMinus: z.number(),
  penaltyMinutes: z.number(),
  powerPlayGoals: z.number(),
  shorthandedGoals: z.number(),
  gameWinningGoals: z.number(),
  shots: z.number(),
  shootingPctg: z.number(),
  avgTimeOnIcePerGame: z.number(),
  faceoffWinPctg: z.number().optional(),
});

/**
 * A club skater line.
 */
export type ClubSkater = z.infer<typeof ClubSkaterSchema>;

/**
 * A goalie's season line in club stats.
 */
export const ClubGoalieSchema = z.looseObject({
  playerId: z.number(),
  firstName: LocalizedStringSchema,
  lastName: LocalizedStringSchema,
  gamesPlayed: z.number(),
  gamesStarted: z.number().optional(),
  wins: z.number().optional(),
  losses: z.number().optional(),
  overtimeLosses: z.number().optional(),
  goalsAgainstAverage: z.number().optional(),
  savePercentage: z.number().optional(),
  shutouts: z.number().optional(),
  shotsAgainst: z.number().optional(),
  saves: z.number().optional(),
});

/**
 * A club goalie line.
 */
export type ClubGoalie = z.infer<typeof ClubGoalieSchema>;

/**
 * Response of `/v1/club-stats/{team}/{season}/{gameType}`.
 */
export const ClubStatsResponseSchema = z.looseObject({
  season: z.union([
    z.string(),
    z.number(),
  ]),
  gameType: z.number(),
  skaters: z.array(ClubSkaterSchema),
  goalies: z.array(ClubGoalieSchema),
});

/**
 * Club stats data.
 */
export type ClubStatsResponse = z.infer<typeof ClubStatsResponseSchema>;
