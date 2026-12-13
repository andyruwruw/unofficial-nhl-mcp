// Packages
import { z } from 'zod';

// Local Imports
import {
  LocalizedStringSchema,
  GameTeamSchema,
} from './common-schemas';
import { GameSummarySchema } from './game-schemas';

/**
 * One betting market price, e.g. a moneyline or a puck line at +1.5.
 */
export const OddsPriceSchema = z.looseObject({
  description: z.string(),
  value: z.number(),
  qualifier: z.string().optional(),
});

export type OddsPrice = z.infer<typeof OddsPriceSchema>;

/**
 * A team's side of a game in the odds feed.
 */
const OddsTeamSchema = z.looseObject({
  abbrev: z.string(),
  odds: z.array(OddsPriceSchema).default([]),
});

/**
 * Response of `/v1/partner-game/{country}/now`: the NHL's betting partner odds for upcoming games.
 */
export const OddsResponseSchema = z.looseObject({
  currentOddsDate: z.string().optional(),
  lastUpdatedUTC: z.string().optional(),
  bettingPartner: z.looseObject({
    name: z.string(),
    country: z.string().optional(),
  }).optional(),
  games: z.array(z.looseObject({
    gameId: z.number(),
    gameType: z.number().optional(),
    startTimeUTC: z.string(),
    awayTeam: OddsTeamSchema,
    homeTeam: OddsTeamSchema,
  })).default([]),
});

export type OddsResponse = z.infer<typeof OddsResponseSchema>;

/**
 * One row in a stats leaders category.
 */
export const LeaderRowSchema = z.looseObject({
  id: z.number(),
  firstName: LocalizedStringSchema,
  lastName: LocalizedStringSchema,
  teamAbbrev: z.string().optional(),
  position: z.string().optional(),
  value: z.number(),
});

export type LeaderRow = z.infer<typeof LeaderRowSchema>;

/**
 * Response of `/v1/{skater|goalie}-stats-leaders/{season}/{gameType}`: top players per category.
 */
export const LeadersResponseSchema = z.record(
  z.string(),
  z.array(LeaderRowSchema),
);

export type LeadersResponse = z.infer<typeof LeadersResponseSchema>;

/**
 * Response of `/v1/season`: every season ID, oldest first.
 */
export const SeasonListSchema = z.array(z.number());

/**
 * One team's row in the standings.
 */
export const StandingSchema = z.looseObject({
  teamAbbrev: LocalizedStringSchema,
  teamName: LocalizedStringSchema,
  teamCommonName: LocalizedStringSchema.optional(),
  placeName: LocalizedStringSchema.optional(),
  conferenceName: z.string().optional(),
  conferenceAbbrev: z.string().optional(),
  divisionName: z.string(),
  divisionAbbrev: z.string(),
  leagueSequence: z.number(),
  conferenceSequence: z.number(),
  divisionSequence: z.number(),
  wildcardSequence: z.number(),
  gamesPlayed: z.number(),
  wins: z.number(),
  losses: z.number(),
  otLosses: z.number(),
  points: z.number(),
  pointPctg: z.number(),
  regulationWins: z.number(),
  regulationPlusOtWins: z.number(),
  goalFor: z.number(),
  goalAgainst: z.number(),
  goalDifferential: z.number(),
  streakCode: z.string().optional(),
  streakCount: z.number().optional(),
  l10Wins: z.number(),
  l10Losses: z.number(),
  l10OtLosses: z.number(),
  homeWins: z.number(),
  homeLosses: z.number(),
  homeOtLosses: z.number(),
  roadWins: z.number(),
  roadLosses: z.number(),
  roadOtLosses: z.number(),
  clinchIndicator: z.string().optional(),
  seasonId: z.number(),
});

/**
 * A standings row.
 */
export type Standing = z.infer<typeof StandingSchema>;

/**
 * Response of `/v1/standings/{date}`.
 */
export const StandingsResponseSchema = z.looseObject({
  standings: z.array(StandingSchema),
});

/**
 * Standings data.
 */
export type StandingsResponse = z.infer<typeof StandingsResponseSchema>;

/**
 * A team as it appears in a playoff series.
 */
export const SeriesTeamSchema = z.looseObject({
  id: z.number(),
  abbrev: z.string(),
  name: LocalizedStringSchema.optional(),
  commonName: LocalizedStringSchema.optional(),
});

/**
 * One series in the playoff bracket.
 */
export const BracketSeriesSchema = z.looseObject({
  seriesTitle: z.string(),
  seriesAbbrev: z.string().optional(),
  seriesLetter: z.string(),
  playoffRound: z.number(),
  topSeedRankAbbrev: z.string().optional(),
  topSeedWins: z.number(),
  bottomSeedRankAbbrev: z.string().optional(),
  bottomSeedWins: z.number(),
  winningTeamId: z.number().optional(),
  topSeedTeam: SeriesTeamSchema.optional(),
  bottomSeedTeam: SeriesTeamSchema.optional(),
});

/**
 * A bracket series.
 */
export type BracketSeries = z.infer<typeof BracketSeriesSchema>;

/**
 * Response of `/v1/playoff-bracket/{year}`.
 */
export const PlayoffBracketSchema = z.looseObject({
  bracketTitle: LocalizedStringSchema.optional(),
  series: z.array(BracketSeriesSchema).default([]),
});

/**
 * Playoff bracket data.
 */
export type PlayoffBracket = z.infer<typeof PlayoffBracketSchema>;

/**
 * Response of `/v1/schedule/playoff-series/{season}/{letter}`.
 */
export const PlayoffSeriesSchema = z.looseObject({
  roundLabel: z.string().optional(),
  seriesLetter: z.string(),
  neededToWin: z.number().optional(),
  topSeedTeam: GameTeamSchema.extend({
    seriesWins: z.number().optional(),
  }).optional(),
  bottomSeedTeam: GameTeamSchema.extend({
    seriesWins: z.number().optional(),
  }).optional(),
  games: z.array(GameSummarySchema.extend({
    gameNumber: z.number().optional(),
    ifNecessary: z.boolean().optional(),
  })),
});

/**
 * Playoff series data.
 */
export type PlayoffSeries = z.infer<typeof PlayoffSeriesSchema>;

/**
 * A prospect in the draft rankings.
 */
export const DraftRankingSchema = z.looseObject({
  firstName: z.string(),
  lastName: z.string(),
  positionCode: z.string().optional(),
  shootsCatches: z.string().optional(),
  heightInInches: z.number().optional(),
  weightInPounds: z.number().optional(),
  lastAmateurClub: z.string().optional(),
  lastAmateurLeague: z.string().optional(),
  birthDate: z.string().optional(),
  birthCountry: z.string().optional(),
  midtermRank: z.number().optional(),
  finalRank: z.number().optional(),
});

/**
 * A draft ranking.
 */
export type DraftRanking = z.infer<typeof DraftRankingSchema>;

/**
 * Response of `/v1/draft/rankings/{year}/{category}`.
 */
export const DraftRankingsResponseSchema = z.looseObject({
  draftYear: z.number(),
  categoryKey: z.string().optional(),
  rankings: z.array(DraftRankingSchema),
});

/**
 * Draft rankings data.
 */
export type DraftRankingsResponse = z.infer<typeof DraftRankingsResponseSchema>;

/**
 * A draft selection.
 */
export const DraftPickSchema = z.looseObject({
  round: z.number(),
  pickInRound: z.number(),
  overallPick: z.number(),
  teamAbbrev: z.string(),
  firstName: LocalizedStringSchema.optional(),
  lastName: LocalizedStringSchema.optional(),
  positionCode: z.string().optional(),
  countryCode: z.string().optional(),
  amateurLeague: z.string().optional(),
  amateurClubName: z.string().optional(),
  teamPickHistory: z.string().optional(),
});

/**
 * A draft pick.
 */
export type DraftPick = z.infer<typeof DraftPickSchema>;

/**
 * Response of `/v1/draft/picks/{year}/{round}`.
 */
export const DraftPicksResponseSchema = z.looseObject({
  draftYear: z.number(),
  state: z.string().optional(),
  picks: z.array(DraftPickSchema),
});

/**
 * Draft picks data.
 */
export type DraftPicksResponse = z.infer<typeof DraftPicksResponseSchema>;

/**
 * A franchise entry from the stats API team list, including relocated and defunct teams.
 */
export const StatsTeamSchema = z.looseObject({
  id: z.number(),
  franchiseId: z.number().nullable(),
  fullName: z.string(),
  triCode: z.string(),
});

/**
 * A stats API team.
 */
export type StatsTeam = z.infer<typeof StatsTeamSchema>;

/**
 * Response of `stats/rest/en/team`.
 */
export const StatsTeamListSchema = z.looseObject({
  data: z.array(StatsTeamSchema),
});
