// Packages
import { z } from 'zod';

/**
 * All-time totals for one team name of a franchise, regular season or playoffs.
 */
export const FranchiseTeamTotalsSchema = z.looseObject({
  franchiseId: z.number(),
  teamId: z.number().nullable().optional(),
  teamName: z.string(),
  triCode: z.string(),
  activeTeam: z.boolean(),
  gameTypeId: z.number(),
  firstSeasonId: z.number(),
  lastSeasonId: z.number().nullable().optional(),
  gamesPlayed: z.number().nullable(),
  wins: z.number().nullable(),
  losses: z.number().nullable(),
  ties: z.number().nullable().optional(),
  overtimeLosses: z.number().nullable().optional(),
  points: z.number().nullable().optional(),
  goalsFor: z.number().nullable(),
  goalsAgainst: z.number().nullable(),
  cups: z.number().nullable().optional(),
  playoffSeasons: z.number().nullable().optional(),
  seriesWins: z.number().nullable().optional(),
  seriesLosses: z.number().nullable().optional(),
});

export type FranchiseTeamTotals = z.infer<typeof FranchiseTeamTotalsSchema>;

/**
 * Response of `franchise-team-totals`.
 */
export const FranchiseTeamTotalsListSchema = z.looseObject({
  data: z.array(FranchiseTeamTotalsSchema),
});

/**
 * A franchise's history page: captains, coaches, general managers and retired numbers as HTML lists.
 */
export const FranchiseDetailSchema = z.looseObject({
  id: z.number(),
  active: z.boolean(),
  firstSeasonId: z.number().nullable().optional(),
  teamAbbrev: z.string().nullable().optional(),
  teamFullName: z.string().nullable().optional(),
  captainHistory: z.string().nullable().optional(),
  coachingHistory: z.string().nullable().optional(),
  generalManagerHistory: z.string().nullable().optional(),
  retiredNumbersSummary: z.string().nullable().optional(),
});

export type FranchiseDetail = z.infer<typeof FranchiseDetailSchema>;

/**
 * Response of `franchise-detail`.
 */
export const FranchiseDetailListSchema = z.looseObject({
  data: z.array(FranchiseDetailSchema),
});

/**
 * A skater's career totals with one franchise.
 */
export const SkaterCareerSchema = z.looseObject({
  playerId: z.number(),
  firstName: z.string(),
  lastName: z.string(),
  positionCode: z.string().nullable().optional(),
  gamesPlayed: z.number(),
  goals: z.number(),
  assists: z.number(),
  points: z.number(),
  firstSeasonForGameType: z.number().nullable().optional(),
  lastSeasonForGameType: z.number().nullable().optional(),
  activePlayer: z.boolean().nullable().optional(),
});

export type SkaterCareer = z.infer<typeof SkaterCareerSchema>;

/**
 * Response of `skater-career-scoring-regular-season`.
 */
export const SkaterCareerListSchema = z.looseObject({
  data: z.array(SkaterCareerSchema),
});

/**
 * A goalie's career totals with one franchise.
 */
export const GoalieCareerSchema = z.looseObject({
  playerId: z.number(),
  firstName: z.string(),
  lastName: z.string(),
  gamesPlayed: z.number(),
  wins: z.number().nullable().optional(),
  shutouts: z.number().nullable().optional(),
  goalsAgainstAverage: z.number().nullable().optional(),
  firstSeasonForGameType: z.number().nullable().optional(),
  lastSeasonForGameType: z.number().nullable().optional(),
  activePlayer: z.boolean().nullable().optional(),
});

export type GoalieCareer = z.infer<typeof GoalieCareerSchema>;

/**
 * Response of `goalie-career-stats`.
 */
export const GoalieCareerListSchema = z.looseObject({
  data: z.array(GoalieCareerSchema),
});

/**
 * An NHL trophy or award.
 */
export const TrophySchema = z.looseObject({
  id: z.number(),
  name: z.string(),
  shortName: z.string().nullable().optional(),
  briefDescription: z.string().nullable().optional(),
  categoryId: z.number().nullable().optional(),
});

export type Trophy = z.infer<typeof TrophySchema>;

/**
 * Response of `trophy`.
 */
export const TrophyListSchema = z.looseObject({
  data: z.array(TrophySchema),
});

/**
 * One award result: a winner, runner-up or finalist in a season.
 */
export const AwardDetailSchema = z.looseObject({
  trophyId: z.number(),
  seasonId: z.number(),
  status: z.string(),
  fullName: z.string().nullable().optional(),
  playerId: z.number().nullable().optional(),
  teamId: z.number().nullable().optional(),
  isRookie: z.boolean().nullable().optional(),
});

export type AwardDetail = z.infer<typeof AwardDetailSchema>;

/**
 * Response of `award-details`.
 */
export const AwardDetailListSchema = z.looseObject({
  data: z.array(AwardDetailSchema),
  total: z.number().optional(),
});
