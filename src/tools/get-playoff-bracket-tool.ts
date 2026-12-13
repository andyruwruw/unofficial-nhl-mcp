// Packages
import { z } from 'zod';

// Local Imports
import {
  GameOutput,
  GameFormat,
} from './format/game-format';
import { SeasonResolver } from '../resolve/season-resolver';
import { NhlNotFoundError } from '../nhl/nhl-errors';
import { ResolveError } from '../resolve/resolve-error';
import { ToolInputs } from './format/tool-inputs';
import { NhlTool } from './nhl-tool';

// Types
import type {
  BracketSeries,
  PlayoffSeries,
} from '../nhl/schemas/league-schemas';
import type { Game } from './format/game-format';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_playoff_bracket`.
 */
const Input = z.object({
  season: ToolInputs.season(),
  series: z.string()
    .regex(/^[A-Oa-o]$/)
    .optional()
    .describe('Series letter A to O from the bracket, to include that series\' games. A-H are round 1, I-L round 2, M-N conference finals, O the Stanley Cup Final.'),
  timezone: ToolInputs.timezone(),
});

/**
 * A team in a series.
 */
const SeedOutput = z.object({
  abbrev: z.string(),
  name: z.string(),
  seed: z.string().optional(),
  wins: z.number(),
});

/**
 * Output of `get_playoff_bracket`.
 */
const Output = z.object({
  season: z.string(),
  projected: z.boolean().describe('True when the playoffs have not started and the matchups are only projected from current standings.'),
  series: z.array(z.object({
    letter: z.string(),
    round: z.number(),
    title: z.string(),
    topSeed: SeedOutput.optional(),
    bottomSeed: SeedOutput.optional(),
    winner: z.string().optional(),
    status: z.string().describe('e.g. "TOR leads 3-1", "Series tied 2-2", "FLA wins 4-1", or "Not set".'),
  })),
  games: z.array(GameOutput)
    .optional()
    .describe('Games in the requested series.'),
});

/**
 * Inferred series type.
 */
type SeriesLine = z.infer<typeof Output>['series'][number];

/**
 * The playoff bracket for a season, and optionally one series' games.
 */
export class GetPlayoffBracketTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * Tool name.
   */
  readonly name = 'get_playoff_bracket';

  /**
   * Tool title.
   */
  readonly title = 'Playoff bracket';

  /**
   * Tool description.
   */
  readonly description = 'Stanley Cup playoff bracket for a season: every series with seeds, series score, status and winner. Before the playoffs start, the NHL publishes matchups projected from current standings; these come back with projected: true. Optional: season (default current), series letter (A-O) to also list that series\' games with scores.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches the bracket and, if asked, one series.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} The bracket.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      seasons,
      dates,
      web,
    } = call.services;
    const [
      season,
      current,
    ] = await Promise.all([
      seasons.resolve(input.season),
      seasons.current(),
    ]);
    const label = SeasonResolver.label(season);
    if (season > current) {
      throw new ResolveError(`The ${label} season hasn't started; the latest is ${SeasonResolver.label(current)}.`);
    }

    let bracket;
    try {
      bracket = call.data(await web.playoffBracket(SeasonResolver.endYear(season)));
    } catch (error) {
      if (error instanceof NhlNotFoundError) {
        throw new ResolveError(`The ${label} playoff bracket isn't available yet. Use get_standings with view "wildcard" for the current playoff picture.`);
      }

      throw error;
    }

    if (bracket.series.length === 0) {
      throw new ResolveError(`The NHL has no playoff bracket for ${label}.`);
    }

    const projected = season === current
      && !bracket.bracketTitle?.default
      && bracket.series.every((series: BracketSeries): boolean => (series.topSeedWins === 0 && series.bottomSeedWins === 0));
    if (projected) {
      call.note('The playoffs have not started. These matchups are projected from current standings and will change until the regular season ends.');
    }

    const output: z.infer<typeof Output> = {
      season: label,
      projected,
      series: bracket.series.map((series: BracketSeries): SeriesLine => (GetPlayoffBracketTool.series(series)))
        .sort((a: SeriesLine, b: SeriesLine): number => (a.letter.localeCompare(b.letter))),
    };

    if (input.series) {
      const timezone = dates.zone(input.timezone);
      const detail: PlayoffSeries = call.data(await web.playoffSeries(
        season,
        input.series,
      ));
      const names = await call.teamNames();

      output.games = detail.games.map((game: PlayoffSeries['games'][number]): Game => (GameFormat.game(
        game,
        {
          dates,
          timezone,
          names,
        },
      )));
    }

    return output;
  }

  /**
   * Trims one series.
   *
   * @param {BracketSeries} series NHL series.
   * @returns {SeriesLine} The trimmed series.
   */
  private static series(series: BracketSeries): SeriesLine {
    const top = series.topSeedTeam;
    const bottom = series.bottomSeedTeam;
    const winner = [
      top,
      bottom,
    ].find((team: BracketSeries['topSeedTeam']): boolean => (Boolean(team) && team!.id === series.winningTeamId));

    return {
      letter: series.seriesLetter,
      round: series.playoffRound,
      title: series.seriesTitle,
      topSeed: top ? {
        abbrev: top.abbrev,
        name: top.name?.default ?? top.commonName?.default ?? top.abbrev,
        seed: series.topSeedRankAbbrev,
        wins: series.topSeedWins,
      } : undefined,
      bottomSeed: bottom ? {
        abbrev: bottom.abbrev,
        name: bottom.name?.default ?? bottom.commonName?.default ?? bottom.abbrev,
        seed: series.bottomSeedRankAbbrev,
        wins: series.bottomSeedWins,
      } : undefined,
      winner: winner?.abbrev,
      status: GetPlayoffBracketTool.status(series),
    };
  }

  /**
   * Describes a series' state.
   *
   * @param {BracketSeries} series NHL series.
   * @returns {string} Human-readable status.
   */
  private static status(series: BracketSeries): string {
    const top = series.topSeedTeam?.abbrev;
    const bottom = series.bottomSeedTeam?.abbrev;
    if (!top || !bottom) {
      return 'Not set';
    }

    const high = Math.max(
      series.topSeedWins,
      series.bottomSeedWins,
    );
    const low = Math.min(
      series.topSeedWins,
      series.bottomSeedWins,
    );
    const leader = series.topSeedWins > series.bottomSeedWins ? top : bottom;

    if (series.winningTeamId) {
      return `${leader} wins ${high}-${low}`;
    }

    if (high === low) {
      return high === 0 ? 'Not started' : `Series tied ${high}-${low}`;
    }

    return `${leader} leads ${high}-${low}`;
  }
}
