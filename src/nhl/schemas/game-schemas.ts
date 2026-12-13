// Packages
import { z } from 'zod';

// Local Imports
import {
  PeriodDescriptorSchema,
  LocalizedStringSchema,
  GameTeamSchema,
  ClockSchema,
} from './common-schemas';

/**
 * A TV broadcast of a game.
 */
export const BroadcastSchema = z.looseObject({
  network: z.string(),
  countryCode: z.string().optional(),
  market: z.string().optional(),
});

/**
 * Fields shared by every game listing: score, schedule and club schedule.
 */
export const GameSummarySchema = z.looseObject({
  tvBroadcasts: z.array(BroadcastSchema).optional(),
  id: z.number(),
  season: z.number(),
  gameType: z.number(),
  gameDate: z.string().optional(),
  venue: LocalizedStringSchema.optional(),
  startTimeUTC: z.string(),
  venueTimezone: z.string().optional(),
  gameState: z.string(),
  gameScheduleState: z.string().optional(),
  awayTeam: GameTeamSchema,
  homeTeam: GameTeamSchema,
  periodDescriptor: PeriodDescriptorSchema.optional(),
  gameOutcome: z.looseObject({
    lastPeriodType: z.string(),
  }).optional(),
  clock: ClockSchema.optional(),
});

/**
 * A game listing.
 */
export type GameSummary = z.infer<typeof GameSummarySchema>;

/**
 * Response of `/v1/score/{date}`.
 */
export const ScoreResponseSchema = z.looseObject({
  currentDate: z.string(),
  prevDate: z.string().optional(),
  nextDate: z.string().optional(),
  games: z.array(GameSummarySchema),
});

/**
 * Scores for a date.
 */
export type ScoreResponse = z.infer<typeof ScoreResponseSchema>;

/**
 * Response of `/v1/schedule/{date}`, a week of games starting on the date.
 */
export const ScheduleResponseSchema = z.looseObject({
  gameWeek: z.array(z.looseObject({
    date: z.string(),
    games: z.array(GameSummarySchema),
  })),
  regularSeasonStartDate: z.string().optional(),
  regularSeasonEndDate: z.string().optional(),
  playoffEndDate: z.string().optional(),
});

/**
 * A week of league-wide games.
 */
export type ScheduleResponse = z.infer<typeof ScheduleResponseSchema>;

/**
 * A player credited with an assist.
 */
export const AssistSchema = z.looseObject({
  playerId: z.number(),
  firstName: LocalizedStringSchema.optional(),
  lastName: LocalizedStringSchema.optional(),
  name: LocalizedStringSchema,
  assistsToDate: z.number().optional(),
});

/**
 * A goal from the gamecenter landing summary.
 */
export const GoalSchema = z.looseObject({
  timeInPeriod: z.string(),
  strength: z.string().optional(),
  playerId: z.number(),
  firstName: LocalizedStringSchema.optional(),
  lastName: LocalizedStringSchema.optional(),
  name: LocalizedStringSchema,
  teamAbbrev: LocalizedStringSchema,
  goalsToDate: z.number().optional(),
  awayScore: z.number(),
  homeScore: z.number(),
  shotType: z.string().optional(),
  goalModifier: z.string().optional(),
  assists: z.array(AssistSchema),
});

/**
 * A goal.
 */
export type Goal = z.infer<typeof GoalSchema>;

/**
 * A penalty from the gamecenter landing summary.
 */
export const PenaltySchema = z.looseObject({
  timeInPeriod: z.string(),
  type: z.string(),
  duration: z.number(),
  descKey: z.string(),
  teamAbbrev: LocalizedStringSchema,
  committedByPlayer: z.looseObject({
    firstName: LocalizedStringSchema,
    lastName: LocalizedStringSchema,
  }).optional(),
  drawnBy: z.looseObject({
    firstName: LocalizedStringSchema,
    lastName: LocalizedStringSchema,
  }).optional(),
  servedBy: LocalizedStringSchema.optional(),
});

/**
 * A shootout attempt from the gamecenter landing summary.
 */
export const ShootoutAttemptSchema = z.looseObject({
  sequence: z.number(),
  playerId: z.number().optional(),
  teamAbbrev: LocalizedStringSchema,
  firstName: LocalizedStringSchema.optional(),
  lastName: LocalizedStringSchema.optional(),
  result: z.string(),
  gameWinner: z.boolean().optional(),
});

/**
 * A shootout attempt.
 */
export type ShootoutAttempt = z.infer<typeof ShootoutAttemptSchema>;

/**
 * A penalty.
 */
export type Penalty = z.infer<typeof PenaltySchema>;

/**
 * Response of `/v1/gamecenter/{id}/landing`.
 */
export const GameLandingSchema = GameSummarySchema.extend({
  summary: z.looseObject({
    scoring: z.array(z.looseObject({
      periodDescriptor: PeriodDescriptorSchema,
      goals: z.array(GoalSchema),
    })).optional(),
    threeStars: z.array(z.looseObject({
      star: z.number(),
      playerId: z.number(),
      teamAbbrev: z.string(),
      name: LocalizedStringSchema,
      position: z.string().optional(),
      goals: z.number().optional(),
      assists: z.number().optional(),
      points: z.number().optional(),
    })).optional(),
    penalties: z.array(z.looseObject({
      periodDescriptor: PeriodDescriptorSchema,
      penalties: z.array(PenaltySchema),
    })).optional(),
    shootout: z.looseObject({
      events: z.array(ShootoutAttemptSchema),
    }).optional(),
  }).optional(),
});

/**
 * Gamecenter landing data.
 */
export type GameLanding = z.infer<typeof GameLandingSchema>;

/**
 * A skater line from the boxscore.
 */
export const BoxscoreSkaterSchema = z.looseObject({
  playerId: z.number(),
  sweaterNumber: z.number().optional(),
  name: LocalizedStringSchema,
  position: z.string(),
  goals: z.number(),
  assists: z.number(),
  points: z.number(),
  plusMinus: z.number(),
  pim: z.number(),
  hits: z.number().optional(),
  powerPlayGoals: z.number().optional(),
  sog: z.number(),
  faceoffWinningPctg: z.number().optional(),
  toi: z.string(),
  blockedShots: z.number().optional(),
  shifts: z.number().optional(),
  giveaways: z.number().optional(),
  takeaways: z.number().optional(),
});

/**
 * A boxscore skater line.
 */
export type BoxscoreSkater = z.infer<typeof BoxscoreSkaterSchema>;

/**
 * A goalie line from the boxscore.
 */
export const BoxscoreGoalieSchema = z.looseObject({
  playerId: z.number(),
  sweaterNumber: z.number().optional(),
  name: LocalizedStringSchema,
  shotsAgainst: z.number().optional(),
  saves: z.number().optional(),
  goalsAgainst: z.number().optional(),
  savePctg: z.number().optional(),
  toi: z.string(),
  starter: z.boolean().optional(),
  decision: z.string().optional(),
});

/**
 * A boxscore goalie line.
 */
export type BoxscoreGoalie = z.infer<typeof BoxscoreGoalieSchema>;

/**
 * One team's players in the boxscore.
 */
export const BoxscoreTeamPlayersSchema = z.looseObject({
  forwards: z.array(BoxscoreSkaterSchema),
  defense: z.array(BoxscoreSkaterSchema),
  goalies: z.array(BoxscoreGoalieSchema),
});

/**
 * One team's boxscore players.
 */
export type BoxscoreTeamPlayers = z.infer<typeof BoxscoreTeamPlayersSchema>;

/**
 * Response of `/v1/gamecenter/{id}/boxscore`.
 */
export const BoxscoreSchema = z.looseObject({
  id: z.number(),
  gameState: z.string(),
  playerByGameStats: z.looseObject({
    awayTeam: BoxscoreTeamPlayersSchema,
    homeTeam: BoxscoreTeamPlayersSchema,
  }).optional(),
});

/**
 * Boxscore data.
 */
export type Boxscore = z.infer<typeof BoxscoreSchema>;

/**
 * One row of a stats API shift chart: a shift (type 517) or a goal marker.
 */
export const ShiftSchema = z.looseObject({
  playerId: z.number(),
  firstName: z.string(),
  lastName: z.string(),
  teamAbbrev: z.string(),
  period: z.number(),
  startTime: z.string(),
  endTime: z.string(),
  duration: z.string().nullable().optional(),
  typeCode: z.number(),
});

export type Shift = z.infer<typeof ShiftSchema>;

/**
 * Response of the stats API shift chart for one game.
 */
export const ShiftChartSchema = z.looseObject({
  data: z.array(ShiftSchema),
});

export type ShiftChart = z.infer<typeof ShiftChartSchema>;

/**
 * Response of `/v1/gamecenter/{id}/right-rail`, used for team stat comparisons.
 */
export const RightRailSchema = z.looseObject({
  teamGameStats: z.array(z.looseObject({
    category: z.string(),
    awayValue: z.union([
      z.number(),
      z.string(),
    ]),
    homeValue: z.union([
      z.number(),
      z.string(),
    ]),
  })).optional(),
});

/**
 * Right-rail data.
 */
export type RightRail = z.infer<typeof RightRailSchema>;

/**
 * A single event from the play-by-play feed.
 */
export const PlaySchema = z.looseObject({
  eventId: z.number(),
  periodDescriptor: PeriodDescriptorSchema,
  timeInPeriod: z.string(),
  typeDescKey: z.string(),
  details: z.record(
    z.string(),
    z.unknown(),
  ).optional(),
});

/**
 * A play-by-play event.
 */
export type Play = z.infer<typeof PlaySchema>;

/**
 * Response of `/v1/gamecenter/{id}/play-by-play`.
 */
export const PlayByPlaySchema = z.looseObject({
  id: z.number(),
  gameType: z.number(),
  gameState: z.string(),
  awayTeam: GameTeamSchema,
  homeTeam: GameTeamSchema,
  plays: z.array(PlaySchema),
  rosterSpots: z.array(z.looseObject({
    playerId: z.number(),
    teamId: z.number(),
    firstName: LocalizedStringSchema,
    lastName: LocalizedStringSchema,
  })),
});

/**
 * Play-by-play data.
 */
export type PlayByPlay = z.infer<typeof PlayByPlaySchema>;
