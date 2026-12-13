// Packages
import { z } from 'zod';

// Local Imports
import { SeasonResolver } from '../resolve/season-resolver';
import { PlayerResolver } from '../resolve/player-resolver';
import { ResolveError } from '../resolve/resolve-error';
import { NhlNotFoundError } from '../nhl/nhl-errors';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type {
  EdgeMeasure,
  EdgeSkater,
  EdgeGoalie,
  EdgeValue,
} from '../nhl/schemas/edge-schemas';
import type { NhlResponse } from '../nhl/nhl-client';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_player_tracking`.
 */
const Input = z.object({
  player: ToolInputs.player(),
  season: ToolInputs.season(),
  gameType: ToolInputs.gameType(),
});

/**
 * A value with how the player ranks.
 */
const Ranked = z.object({
  value: z.union([
    z.number(),
    z.string(),
  ]),
  percentile: z.number()
    .optional()
    .describe('Share of NHL players this player beats, 0 to 1 (0.95 = top 5%).'),
  leagueAverage: z.number().optional(),
});

/**
 * Shots or saves from one range of the ice.
 */
const RangeOutput = z.object({
  range: z.string().describe('all, highDanger (slot and crease), midRange or longRange.'),
  shots: z.number().optional(),
  goals: z.number().optional(),
  shootingPct: z.number().optional(),
  saves: z.number().optional(),
  goalsAgainst: z.number().optional(),
  savePct: z.number().optional(),
  percentile: z.number().optional(),
});

/**
 * Output of `get_player_tracking`.
 */
const Output = z.object({
  playerId: z.number(),
  name: z.string(),
  position: z.string(),
  season: z.string(),
  gameType: z.string(),
  skating: z.object({
    topSpeedMph: Ranked.optional(),
    burstsOver20Mph: Ranked.optional(),
    distanceMiles: Ranked.optional(),
    mostDistanceInAGameMiles: Ranked.optional(),
  }).optional(),
  topShotSpeedMph: Ranked.optional(),
  shotsByRange: z.array(RangeOutput).optional(),
  topShotAreas: z.array(z.object({
    area: z.string(),
    shots: z.number(),
    percentile: z.number().optional(),
  })).optional(),
  zoneTime: z.object({
    offensive: Ranked,
    neutral: Ranked,
    defensive: Ranked,
  })
    .optional()
    .describe('Share of ice time spent in each zone, all situations.'),
  goalie: z.record(
    z.string(),
    Ranked,
  )
    .optional()
    .describe('Goalie rate stats: goalsAgainstAvg, gamesAbove900 (share of games with a .900+ save %), goalDifferentialPer60, goalSupportAvg, pointPctg.'),
  savesByRange: z.array(RangeOutput).optional(),
  bestSaveAreas: z.array(z.object({
    area: z.string(),
    saves: z.number(),
    savePct: z.number().optional(),
  })).optional(),
});

/**
 * NHL Edge puck and player tracking for one player and season.
 */
export class GetPlayerTrackingTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * First season with NHL Edge data.
   */
  private static readonly FIRST_SEASON = 20212022;

  /**
   * Readable names for the shot range codes.
   */
  private static readonly RANGES: Readonly<Record<string, string>> = {
    all: 'all',
    high: 'highDanger',
    mid: 'midRange',
    long: 'longRange',
  };

  /**
   * Tool name.
   */
  readonly name = 'get_player_tracking';

  /**
   * Tool title.
   */
  readonly title = 'Player tracking (NHL Edge)';

  /**
   * Tool description.
   */
  readonly description = 'NHL Edge puck and player tracking for one player and season, with percentiles against the league. Skaters: top skating speed, bursts over 20 mph, distance skated, hardest shot, shots and goals by range and ice area, and time in each zone. Goalies: save % by range and area plus rate stats. Data starts in 2021-22. Use for "how fast is McDavid", "who has the hardest shot on the Leafs" (one player at a time), "where does he shoot from". Optional: season, gameType.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches and trims the tracking data.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The tracking summary.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      players,
      seasons,
      web,
    } = call.services;
    const [
      match,
      season,
    ] = await Promise.all([
      players.resolveMatch(input.player),
      seasons.resolve(input.season),
    ]);
    if (season < GetPlayerTrackingTool.FIRST_SEASON) {
      throw new ResolveError(`NHL Edge tracking starts in ${SeasonResolver.label(GetPlayerTrackingTool.FIRST_SEASON)}; there is none for ${SeasonResolver.label(season)}.`);
    }

    if (match.alsoMatched.length) {
      call.note(PlayerResolver.alsoMatchedNote(
        input.player,
        match.alsoMatched,
      ));
    }

    const landing = call.data(await web.playerLanding(match.playerId));
    const gameType = ToolInputs.gameTypeCode(input.gameType);
    const base = {
      playerId: match.playerId,
      name: StatFormat.name(
        landing.firstName,
        landing.lastName,
      ),
      position: landing.position,
      season: SeasonResolver.label(season),
      gameType: input.gameType,
    };

    if (landing.position === 'G') {
      const edge = call.data(await GetPlayerTrackingTool.found(
        web.edgeGoalie(
          match.playerId,
          season,
          gameType,
        ),
        base.name,
        season,
        gameType,
      ));

      GetPlayerTrackingTool.checkCoverage(
        edge,
        season,
        gameType,
        base.name,
        call,
      );

      return {
        ...base,
        ...GetPlayerTrackingTool.goalie(edge),
      };
    }

    const edge = call.data(await GetPlayerTrackingTool.found(
      web.edgeSkater(
        match.playerId,
        season,
        gameType,
      ),
      base.name,
      season,
      gameType,
    ));

    GetPlayerTrackingTool.checkCoverage(
      edge,
      season,
      gameType,
      base.name,
      call,
    );

    return {
      ...base,
      ...GetPlayerTrackingTool.skater(edge),
    };
  }

  /**
   * Turns Edge's 404 for a season or game type it has nothing for into a clear error.
   *
   * @param {Promise<NhlResponse<T>>} request Edge request.
   * @param {string} name Player name.
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @returns {Promise<NhlResponse<T>>} The response.
   */
  private static async found<T>(
    request: Promise<NhlResponse<T>>,
    name: string,
    season: number,
    gameType: number,
  ): Promise<NhlResponse<T>> {
    try {
      return await request;
    } catch (error) {
      if (error instanceof NhlNotFoundError) {
        throw new ResolveError(`NHL Edge has no ${gameType === 3 ? 'playoff' : 'regular season'} tracking for ${name} in ${SeasonResolver.label(season)}.`);
      }

      throw error;
    }
  }

  /**
   * Notes when the player has no tracking for the requested season and game type.
   *
   * @param {EdgeSkater | EdgeGoalie} edge Tracking response.
   * @param {number} season Season ID.
   * @param {number} gameType 2 or 3.
   * @param {string} name Player name.
   * @param {ToolCall} call Services for this call.
   */
  private static checkCoverage(
    edge: EdgeSkater | EdgeGoalie,
    season: number,
    gameType: number,
    name: string,
    call: ToolCall,
  ): void {
    const covered = edge.seasonsWithEdgeStats.some((entry: { id: number, gameTypes: number[] }): boolean => (entry.id === season && entry.gameTypes.includes(gameType)));

    if (!covered) {
      const available = edge.seasonsWithEdgeStats.map((entry: { id: number }): string => (SeasonResolver.label(entry.id)));

      call.note(`NHL Edge has no ${gameType === 3 ? 'playoff' : 'regular season'} tracking for ${name} in ${SeasonResolver.label(season)}.${available.length ? ` Seasons with tracking: ${available.join(', ')}.` : ''}`);
    }
  }

  /**
   * Trims skater tracking.
   *
   * @param {EdgeSkater} edge Tracking response.
   * @returns {Partial<z.infer<typeof Output>>} The skater fields.
   */
  private static skater(edge: EdgeSkater): Partial<z.infer<typeof Output>> {
    const zone = edge.zoneTimeDetails;

    return {
      skating: {
        topSpeedMph: GetPlayerTrackingTool.measure(edge.skatingSpeed?.speedMax),
        burstsOver20Mph: GetPlayerTrackingTool.value(edge.skatingSpeed?.burstsOver20),
        distanceMiles: GetPlayerTrackingTool.measure(edge.totalDistanceSkated),
        mostDistanceInAGameMiles: GetPlayerTrackingTool.measure(edge.distanceMaxGame),
      },
      topShotSpeedMph: GetPlayerTrackingTool.measure(edge.topShotSpeed),
      shotsByRange: edge.sogSummary.map((range: EdgeSkater['sogSummary'][number]): z.infer<typeof RangeOutput> => ({
        range: GetPlayerTrackingTool.RANGES[range.locationCode] ?? range.locationCode,
        shots: range.shots,
        goals: range.goals,
        shootingPct: StatFormat.round(range.shootingPctg),
        percentile: StatFormat.round(range.shotsPercentile),
      })),
      topShotAreas: [...edge.sogDetails].sort((a: { shots: number }, b: { shots: number }): number => (b.shots - a.shots))
        .slice(
          0,
          6,
        )
        .map((area: EdgeSkater['sogDetails'][number]): { area: string, shots: number, percentile?: number } => ({
          area: area.area,
          shots: area.shots,
          percentile: StatFormat.round(area.shotsPercentile),
        })),
      zoneTime: zone ? {
        offensive: {
          value: StatFormat.round(zone.offensiveZonePctg)!,
          percentile: StatFormat.round(zone.offensiveZonePercentile),
        },
        neutral: {
          value: StatFormat.round(zone.neutralZonePctg)!,
          percentile: StatFormat.round(zone.neutralZonePercentile),
        },
        defensive: {
          value: StatFormat.round(zone.defensiveZonePctg)!,
          percentile: StatFormat.round(zone.defensiveZonePercentile),
        },
      } : undefined,
    };
  }

  /**
   * Trims goalie tracking.
   *
   * @param {EdgeGoalie} edge Tracking response.
   * @returns {Partial<z.infer<typeof Output>>} The goalie fields.
   */
  private static goalie(edge: EdgeGoalie): Partial<z.infer<typeof Output>> {
    const stats: Record<string, z.infer<typeof Ranked>> = {};

    for (const [key, value] of Object.entries(edge.stats)) {
      stats[key] = GetPlayerTrackingTool.value(value)!;
    }

    return {
      goalie: stats,
      savesByRange: edge.shotLocationSummary.map((range: EdgeGoalie['shotLocationSummary'][number]): z.infer<typeof RangeOutput> => ({
        range: GetPlayerTrackingTool.RANGES[range.locationCode] ?? range.locationCode,
        saves: range.saves,
        goalsAgainst: range.goalsAgainst,
        savePct: StatFormat.round(range.savePctg),
        percentile: StatFormat.round(range.savePctgPercentile),
      })),
      bestSaveAreas: [...edge.shotLocationDetails].sort((a: { saves: number }, b: { saves: number }): number => (b.saves - a.saves))
        .slice(
          0,
          6,
        )
        .map((area: EdgeGoalie['shotLocationDetails'][number]): { area: string, saves: number, savePct?: number } => ({
          area: area.area,
          saves: area.saves,
          savePct: StatFormat.round(area.savePctg),
        })),
    };
  }

  /**
   * A measurement in imperial units with its percentile.
   *
   * @param {EdgeMeasure | undefined} measure Edge measurement.
   * @returns {z.infer<typeof Ranked> | undefined} The ranked value.
   */
  private static measure(measure: EdgeMeasure | undefined): z.infer<typeof Ranked> | undefined {
    return measure ? {
      value: StatFormat.round(
        measure.imperial,
        2,
      )!,
      percentile: StatFormat.round(measure.percentile),
      leagueAverage: StatFormat.round(
        measure.leagueAvg?.imperial,
        2,
      ),
    } : undefined;
  }

  /**
   * A count or rate with its percentile.
   *
   * @param {EdgeValue | undefined} value Edge value.
   * @returns {z.infer<typeof Ranked> | undefined} The ranked value.
   */
  private static value(value: EdgeValue | undefined): z.infer<typeof Ranked> | undefined {
    if (!value) {
      return undefined;
    }

    const average = typeof value.leagueAvg === 'number' ? value.leagueAvg : value.leagueAvg?.value;

    return {
      value: StatFormat.round(value.value)!,
      percentile: StatFormat.round(value.percentile),
      leagueAverage: StatFormat.round(average),
    };
  }
}
