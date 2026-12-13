// Packages
import { z } from 'zod';

// Local Imports
import { StatFormat } from './stat-format';

// Types
import type { PlayerTotals } from '../../nhl/schemas/player-schemas';

/**
 * Season or career totals for a skater or goalie. Only the fields that apply are present.
 */
export const TotalsOutput = z.object({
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
  shootingPct: z.number().optional(),
  avgToi: z.string().optional(),
  faceoffPct: z.number().optional(),
  wins: z.number().optional(),
  losses: z.number().optional(),
  otLosses: z.number().optional(),
  goalsAgainstAvg: z.number().optional(),
  savePct: z.number().optional(),
  shutouts: z.number().optional(),
  gamesStarted: z.number().optional(),
  shotsAgainst: z.number().optional(),
  saves: z.number().optional(),
  goalsAgainst: z.number().optional(),
});

/**
 * Season or career totals.
 */
export type Totals = z.infer<typeof TotalsOutput>;

/**
 * Formats player data.
 */
export class PlayerFormat {
  /**
   * Trims NHL totals.
   *
   * @param {PlayerTotals | undefined} totals NHL totals.
   * @returns {Totals | undefined} The trimmed totals.
   */
  static totals(totals: PlayerTotals | undefined): Totals | undefined {
    if (!totals) {
      return undefined;
    }

    return {
      gamesPlayed: totals.gamesPlayed,
      goals: totals.goals,
      assists: totals.assists,
      points: totals.points,
      plusMinus: totals.plusMinus,
      pim: totals.pim,
      powerPlayGoals: totals.powerPlayGoals,
      powerPlayPoints: totals.powerPlayPoints,
      shorthandedGoals: totals.shorthandedGoals,
      shorthandedPoints: totals.shorthandedPoints,
      gameWinningGoals: totals.gameWinningGoals,
      otGoals: totals.otGoals,
      shots: totals.shots,
      shootingPct: StatFormat.round(totals.shootingPctg),
      avgToi: totals.avgToi,
      faceoffPct: StatFormat.round(totals.faceoffWinningPctg),
      wins: totals.wins,
      losses: totals.losses,
      otLosses: totals.otLosses,
      goalsAgainstAvg: StatFormat.round(
        totals.goalsAgainstAvg,
        2,
      ),
      savePct: StatFormat.round(totals.savePctg),
      shutouts: totals.shutouts,
      gamesStarted: totals.gamesStarted,
      shotsAgainst: totals.shotsAgainst,
      saves: totals.shotsAgainst !== undefined && totals.goalsAgainst !== undefined ? totals.shotsAgainst - totals.goalsAgainst : undefined,
      goalsAgainst: totals.goalsAgainst,
    };
  }
}
