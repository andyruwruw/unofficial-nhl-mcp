// Packages
import { z } from 'zod';

// Local Imports
import { LocalizedStringSchema } from './common-schemas';

/**
 * Season or career totals on a player page. Skaters and goalies share this shape with different fields filled in.
 */
export const PlayerTotalsSchema = z.looseObject({
  gamesPlayed: z.number().optional(),
  goals: z.number().optional(),
  assists: z.number().optional(),
  points: z.number().optional(),
  plusMinus: z.number().optional(),
  pim: z.number().optional(),
  powerPlayGoals: z.number().optional(),
  powerPlayPoints: z.number().optional(),
  shorthandedGoals: z.number().optional(),
  shorthandedPoints: z.number().optional(),
  gameWinningGoals: z.number().optional(),
  otGoals: z.number().optional(),
  shots: z.number().optional(),
  shootingPctg: z.number().optional(),
  avgToi: z.string().optional(),
  faceoffWinningPctg: z.number().optional(),
  wins: z.number().optional(),
  losses: z.number().optional(),
  otLosses: z.number().optional(),
  goalsAgainstAvg: z.number().optional(),
  savePctg: z.number().optional(),
  shutouts: z.number().optional(),
  gamesStarted: z.number().optional(),
  shotsAgainst: z.number().optional(),
  goalsAgainst: z.number().optional(),
});

/**
 * Player totals.
 */
export type PlayerTotals = z.infer<typeof PlayerTotalsSchema>;

/**
 * One season on one team from a player's history.
 */
export const PlayerSeasonSchema = PlayerTotalsSchema.extend({
  season: z.number(),
  gameTypeId: z.number(),
  leagueAbbrev: z.string(),
  teamName: LocalizedStringSchema,
  sequence: z.number().optional(),
});

/**
 * A player season.
 */
export type PlayerSeason = z.infer<typeof PlayerSeasonSchema>;

/**
 * One recent game on a player page.
 */
export const PlayerRecentGameSchema = z.looseObject({
  gameId: z.number(),
  gameDate: z.string(),
  gameTypeId: z.number().optional(),
  teamAbbrev: z.string(),
  opponentAbbrev: z.string(),
  homeRoadFlag: z.string(),
  goals: z.number().optional(),
  assists: z.number().optional(),
  points: z.number().optional(),
  plusMinus: z.number().optional(),
  pim: z.number().optional(),
  shots: z.number().optional(),
  toi: z.string().optional(),
  decision: z.string().optional(),
  shotsAgainst: z.number().optional(),
  goalsAgainst: z.number().optional(),
  savePctg: z.number().optional(),
});

/**
 * A recent game.
 */
export type PlayerRecentGame = z.infer<typeof PlayerRecentGameSchema>;

/**
 * Response of `/v1/player/{id}/landing`.
 */
export const PlayerLandingSchema = z.looseObject({
  playerId: z.number(),
  isActive: z.boolean(),
  currentTeamAbbrev: z.string().optional(),
  fullTeamName: LocalizedStringSchema.optional(),
  firstName: LocalizedStringSchema,
  lastName: LocalizedStringSchema,
  sweaterNumber: z.number().optional(),
  position: z.string(),
  heightInInches: z.number().optional(),
  weightInPounds: z.number().optional(),
  birthDate: z.string().optional(),
  birthCity: LocalizedStringSchema.optional(),
  birthStateProvince: LocalizedStringSchema.optional(),
  birthCountry: z.string().optional(),
  shootsCatches: z.string().optional(),
  draftDetails: z.looseObject({
    year: z.number(),
    teamAbbrev: z.string(),
    round: z.number(),
    pickInRound: z.number(),
    overallPick: z.number(),
  }).optional(),
  inHHOF: z.number().optional(),
  featuredStats: z.looseObject({
    season: z.number(),
    regularSeason: z.looseObject({
      subSeason: PlayerTotalsSchema.optional(),
      career: PlayerTotalsSchema.optional(),
    }).optional(),
    playoffs: z.looseObject({
      subSeason: PlayerTotalsSchema.optional(),
      career: PlayerTotalsSchema.optional(),
    }).optional(),
  }).optional(),
  careerTotals: z.looseObject({
    regularSeason: PlayerTotalsSchema.optional(),
    playoffs: PlayerTotalsSchema.optional(),
  }).optional(),
  last5Games: z.array(PlayerRecentGameSchema).optional(),
  seasonTotals: z.array(PlayerSeasonSchema).optional(),
  awards: z.array(z.looseObject({
    trophy: LocalizedStringSchema,
    seasons: z.array(z.looseObject({
      seasonId: z.number(),
    })),
  })).optional(),
});

/**
 * Player page data.
 */
export type PlayerLanding = z.infer<typeof PlayerLandingSchema>;

/**
 * One game in a player's game log.
 */
export const GameLogEntrySchema = PlayerRecentGameSchema.extend({
  powerPlayGoals: z.number().optional(),
  powerPlayPoints: z.number().optional(),
  gameWinningGoals: z.number().optional(),
  shifts: z.number().optional(),
  gamesStarted: z.number().optional(),
});

/**
 * A game log entry.
 */
export type GameLogEntry = z.infer<typeof GameLogEntrySchema>;

/**
 * Response of `/v1/player/{id}/game-log/{season}/{gameType}`.
 */
export const GameLogResponseSchema = z.looseObject({
  seasonId: z.number().optional(),
  gameTypeId: z.number().optional(),
  playerStatsSeasons: z.array(z.looseObject({
    season: z.number(),
    gameTypes: z.array(z.number()),
  })).optional(),
  gameLog: z.array(GameLogEntrySchema).default([]),
});

/**
 * Game log data.
 */
export type GameLogResponse = z.infer<typeof GameLogResponseSchema>;

/**
 * One result from the player search API.
 */
export const PlayerSearchResultSchema = z.looseObject({
  playerId: z.string(),
  name: z.string(),
  positionCode: z.string().nullable().optional(),
  teamAbbrev: z.string().nullable().optional(),
  lastTeamAbbrev: z.string().nullable().optional(),
  lastSeasonId: z.string().nullable().optional(),
  sweaterNumber: z.number().nullable().optional(),
  active: z.boolean(),
  birthCountry: z.string().nullable().optional(),
});

/**
 * A player search result.
 */
export type PlayerSearchResult = z.infer<typeof PlayerSearchResultSchema>;

/**
 * Response of the player search API.
 */
export const PlayerSearchResponseSchema = z.array(PlayerSearchResultSchema);
