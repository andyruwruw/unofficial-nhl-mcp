// Packages
import { z } from 'zod';

/**
 * A measurement in imperial and metric units, with the player's percentile.
 */
export const EdgeMeasureSchema = z.looseObject({
  imperial: z.number(),
  metric: z.number(),
  percentile: z.number().optional(),
  leagueAvg: z.looseObject({
    imperial: z.number(),
    metric: z.number(),
  }).optional(),
});

export type EdgeMeasure = z.infer<typeof EdgeMeasureSchema>;

/**
 * A count or rate with the player's percentile.
 */
export const EdgeValueSchema = z.looseObject({
  value: z.number(),
  percentile: z.number().optional(),
  leagueAvg: z.union([
    z.number(),
    z.looseObject({
      value: z.number(),
    }),
  ]).optional(),
});

export type EdgeValue = z.infer<typeof EdgeValueSchema>;

/**
 * Seasons with tracking data.
 */
const EdgeSeasonsSchema = z.array(z.looseObject({
  id: z.number(),
  gameTypes: z.array(z.number()),
})).default([]);

/**
 * Response of `/v1/edge/skater-detail/{id}/{season}/{gameType}`: NHL Edge puck and player tracking for one skater.
 */
export const EdgeSkaterSchema = z.looseObject({
  seasonsWithEdgeStats: EdgeSeasonsSchema,
  topShotSpeed: EdgeMeasureSchema.optional(),
  skatingSpeed: z.looseObject({
    speedMax: EdgeMeasureSchema.optional(),
    burstsOver20: EdgeValueSchema.optional(),
  }).optional(),
  totalDistanceSkated: EdgeMeasureSchema.optional(),
  distanceMaxGame: EdgeMeasureSchema.optional(),
  sogSummary: z.array(z.looseObject({
    locationCode: z.string(),
    shots: z.number(),
    shotsPercentile: z.number().optional(),
    goals: z.number(),
    goalsPercentile: z.number().optional(),
    shootingPctg: z.number().optional(),
    shootingPctgPercentile: z.number().optional(),
  })).default([]),
  sogDetails: z.array(z.looseObject({
    area: z.string(),
    shots: z.number(),
    shotsPercentile: z.number().optional(),
  })).default([]),
  zoneTimeDetails: z.looseObject({
    offensiveZonePctg: z.number(),
    offensiveZonePercentile: z.number().optional(),
    neutralZonePctg: z.number(),
    neutralZonePercentile: z.number().optional(),
    defensiveZonePctg: z.number(),
    defensiveZonePercentile: z.number().optional(),
  }).optional(),
});

export type EdgeSkater = z.infer<typeof EdgeSkaterSchema>;

/**
 * Response of `/v1/edge/goalie-detail/{id}/{season}/{gameType}`: NHL Edge tracking for one goalie.
 */
export const EdgeGoalieSchema = z.looseObject({
  seasonsWithEdgeStats: EdgeSeasonsSchema,
  stats: z.record(
    z.string(),
    EdgeValueSchema,
  ).default({}),
  shotLocationSummary: z.array(z.looseObject({
    locationCode: z.string(),
    saves: z.number(),
    goalsAgainst: z.number(),
    savePctg: z.number().optional(),
    savePctgPercentile: z.number().optional(),
  })).default([]),
  shotLocationDetails: z.array(z.looseObject({
    area: z.string(),
    saves: z.number(),
    savePctg: z.number().optional(),
    savesPercentile: z.number().optional(),
  })).default([]),
});

export type EdgeGoalie = z.infer<typeof EdgeGoalieSchema>;
