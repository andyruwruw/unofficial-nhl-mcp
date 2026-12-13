// Packages
import { z } from 'zod';

// Local Imports
import { ResolveError } from '../resolve/resolve-error';
import { TextMatcher } from '../resolve/text-matcher';
import { ToolInputs } from './format/tool-inputs';
import { StatFormat } from './format/stat-format';
import { NhlTool } from './nhl-tool';

// Types
import type { Standing } from '../nhl/schemas/league-schemas';
import type { ToolCall } from './tool-call';

/**
 * Input for `get_standings`.
 */
const Input = z.object({
  view: z.enum([
    'division',
    'conference',
    'league',
    'wildcard',
  ])
    .default('division')
    .describe('division: grouped by division. conference: grouped by conference. league: one table. wildcard: per conference, the top three of each division then the wild card race. Default division.'),
  group: z.string()
    .optional()
    .describe('Only show one division or conference, e.g. Atlantic, Pacific, Eastern, Western.'),
  date: z.string()
    .optional()
    .describe('Standings as of YYYY-MM-DD (or today/yesterday). Defaults to current standings.'),
  limit: z.number()
    .int()
    .min(1)
    .max(32)
    .optional()
    .describe('Only the top N teams in each group. Default: every team.'),
  timezone: ToolInputs.timezone(),
});

/**
 * One team's standings row.
 */
const RowOutput = z.object({
  rank: z.number().describe('Position within the group.'),
  abbrev: z.string(),
  name: z.string(),
  division: z.string(),
  conference: z.string().optional(),
  gamesPlayed: z.number(),
  wins: z.number(),
  losses: z.number(),
  otLosses: z.number(),
  points: z.number(),
  pointPct: z.number(),
  regulationWins: z.number(),
  regulationPlusOtWins: z.number(),
  goalsFor: z.number(),
  goalsAgainst: z.number(),
  goalDifferential: z.number(),
  streak: z.string().optional(),
  lastTen: z.string(),
  home: z.string(),
  road: z.string(),
  clinched: z.string()
    .optional()
    .describe('NHL clinch code, present only once a team has clinched or been eliminated (usually late in the season): x playoff spot, y division, z conference, p Presidents\' Trophy, e eliminated.'),
  clinchStatus: z.string()
    .optional()
    .describe('The clinch code in words, e.g. "clinched division".'),
  wildcardSlot: z.string()
    .optional()
    .describe('In the wildcard view: e.g. "Atlantic 1", "WC1", or "out".'),
  pointsBehindCutoff: z.number()
    .optional()
    .describe('In the wildcard view, for teams outside a playoff spot: points behind the second wild card team.'),
});

/**
 * Output of `get_standings`.
 */
const Output = z.object({
  asOf: z.string(),
  view: z.string(),
  groups: z.array(z.object({
    name: z.string(),
    teams: z.array(RowOutput),
  })),
});

/**
 * Inferred row type.
 */
type Row = z.infer<typeof RowOutput>;

/**
 * NHL standings by division, conference, league or wild card.
 */
export class GetStandingsTool extends NhlTool<typeof Input, typeof Output> {
  /**
   * NHL clinch codes in words.
   */
  private static readonly CLINCH: Readonly<Record<string, string>> = {
    x: 'clinched playoff spot',
    y: 'clinched division',
    z: 'clinched conference',
    p: 'clinched Presidents\' Trophy',
    e: 'eliminated',
  };

  /**
   * Tool name.
   */
  readonly name = 'get_standings';

  /**
   * Tool title.
   */
  readonly title = 'Standings';

  /**
   * Tool description.
   */
  readonly description = 'NHL standings: record (W-L-OTL), points, point %, regulation wins, goal differential, streak, last ten, home and road records, and clinch status once teams clinch. Views: division (default), conference, league, or wildcard (playoff picture). Optional: group to show one division or conference (Atlantic, Metropolitan, Central, Pacific, Eastern, Western), date for historical standings, limit for the top N per group.';

  /**
   * Input schema.
   */
  readonly input = Input;

  /**
   * Output schema.
   */
  readonly output = Output;

  /**
   * Fetches standings and groups them.
   *
   * @param {z.infer<typeof Input>} input Validated input.
   * @param {ToolCall} call Services for this call.
   * @returns {Promise<z.infer<typeof Output>>} Grouped standings.
   */
  protected async execute(
    input: z.infer<typeof Input>,
    call: ToolCall,
  ): Promise<z.infer<typeof Output>> {
    const {
      dates,
      web,
    } = call.services;
    const date = input.date ? dates.resolve(
      input.date,
      dates.zone(input.timezone),
    ) : 'now';

    const response = call.data(await web.standings(date));
    if (!response.standings.length) {
      call.note(`The NHL has no standings for ${date === 'now' ? 'today' : date}. The date may be in the future or in the offseason; standings exist only for regular season dates.`);
    }

    const rows = [...response.standings].sort((a: Standing, b: Standing): number => (a.leagueSequence - b.leagueSequence));
    let groups = GetStandingsTool.group(
      rows,
      input.view,
    );

    if (input.group) {
      const wanted = TextMatcher.normalize(input.group);

      groups = groups.filter((group: z.infer<typeof Output>['groups'][number]): boolean => (TextMatcher.normalize(group.name).startsWith(wanted)));

      if (!groups.length) {
        throw new ResolveError(`No group named "${input.group}" in the ${input.view} view. Divisions (division view): Atlantic, Metropolitan, Central, Pacific. Conferences (conference and wildcard views): Eastern, Western.`);
      }
    }

    return {
      asOf: date === 'now' ? dates.today(input.timezone) : date,
      view: input.view,
      groups: groups.map((group: z.infer<typeof Output>['groups'][number]): z.infer<typeof Output>['groups'][number] => ({
        ...group,
        teams: group.teams.slice(
          0,
          input.limit,
        ),
      })),
    };
  }

  /**
   * Groups rows for a view.
   *
   * @param {Standing[]} rows Standings sorted by league rank.
   * @param {z.infer<typeof Input>['view']} view Requested view.
   * @returns {z.infer<typeof Output>['groups']} Groups with ranked rows.
   */
  private static group(
    rows: Standing[],
    view: z.infer<typeof Input>['view'],
  ): z.infer<typeof Output>['groups'] {
    if (view === 'league') {
      return [
        {
          name: 'NHL',
          teams: rows.map((row: Standing, index: number): Row => (GetStandingsTool.row(
            row,
            index + 1,
          ))),
        },
      ];
    }

    if (view === 'wildcard') {
      return GetStandingsTool.byKey(
        rows,
        (row: Standing): string => (row.conferenceName ?? 'NHL'),
      ).map((group: { name: string, rows: Standing[] }): z.infer<typeof Output>['groups'][number] => (GetStandingsTool.wildcard(
        group.name,
        group.rows,
      )));
    }

    return GetStandingsTool.byKey(
      rows,
      (row: Standing): string => (view === 'division' ? row.divisionName : (row.conferenceName ?? 'NHL')),
    ).map((group: { name: string, rows: Standing[] }): z.infer<typeof Output>['groups'][number] => ({
      name: group.name,
      teams: group.rows.map((row: Standing, index: number): Row => (GetStandingsTool.row(
        row,
        index + 1,
      ))),
    }));
  }

  /**
   * Orders a conference as division leaders, then the wild card race.
   *
   * @param {string} name Conference name.
   * @param {Standing[]} rows Conference rows.
   * @returns {z.infer<typeof Output>['groups'][number]} The wildcard group.
   */
  private static wildcard(
    name: string,
    rows: Standing[],
  ): z.infer<typeof Output>['groups'][number] {
    const leaders = rows.filter((row: Standing): boolean => (row.wildcardSequence === 0))
      .sort((a: Standing, b: Standing): number => (a.divisionName.localeCompare(b.divisionName) || a.divisionSequence - b.divisionSequence));
    const race = rows.filter((row: Standing): boolean => (row.wildcardSequence > 0))
      .sort((a: Standing, b: Standing): number => (a.wildcardSequence - b.wildcardSequence));
    const cutoff = race.find((row: Standing): boolean => (row.wildcardSequence === 2))?.points;

    return {
      name,
      teams: [
        ...leaders,
        ...race,
      ].map((row: Standing, index: number): Row => ({
        ...GetStandingsTool.row(
          row,
          index + 1,
        ),
        wildcardSlot: GetStandingsTool.slot(row),
        pointsBehindCutoff: row.wildcardSequence > 2 && cutoff !== undefined ? cutoff - row.points : undefined,
      })),
    };
  }

  /**
   * Labels a team's playoff slot.
   *
   * @param {Standing} row Standings row.
   * @returns {string} e.g. `Atlantic 1`, `WC2`, or `out`.
   */
  private static slot(row: Standing): string {
    if (row.wildcardSequence === 0) {
      return `${row.divisionName} ${row.divisionSequence}`;
    }

    return row.wildcardSequence <= 2 ? `WC${row.wildcardSequence}` : 'out';
  }

  /**
   * Groups rows by a key, keeping league order within each group and ordering groups by name.
   *
   * @param {Standing[]} rows Rows sorted by league rank.
   * @param {(row: Standing) => string} key Group key.
   * @returns {{ name: string, rows: Standing[] }[]} Groups.
   */
  private static byKey(
    rows: Standing[],
    key: (row: Standing) => string,
  ): { name: string, rows: Standing[] }[] {
    const groups = new Map<string, Standing[]>();

    for (const row of rows) {
      const name = key(row);

      groups.set(
        name,
        [
          ...groups.get(name) ?? [],
          row,
        ],
      );
    }

    return [...groups.entries()].sort((a: [string, Standing[]], b: [string, Standing[]]): number => (a[0].localeCompare(b[0])))
      .map((entry: [string, Standing[]]): { name: string, rows: Standing[] } => ({
        name: entry[0],
        rows: entry[1],
      }));
  }

  /**
   * Trims one standings row.
   *
   * @param {Standing} row NHL row.
   * @param {number} rank Position within its group.
   * @returns {Row} The trimmed row.
   */
  private static row(
    row: Standing,
    rank: number,
  ): Row {
    return {
      rank,
      abbrev: row.teamAbbrev.default,
      name: row.teamName.default,
      division: row.divisionName,
      conference: row.conferenceName,
      gamesPlayed: row.gamesPlayed,
      wins: row.wins,
      losses: row.losses,
      otLosses: row.otLosses,
      points: row.points,
      pointPct: StatFormat.round(row.pointPctg)!,
      regulationWins: row.regulationWins,
      regulationPlusOtWins: row.regulationPlusOtWins,
      goalsFor: row.goalFor,
      goalsAgainst: row.goalAgainst,
      goalDifferential: row.goalDifferential,
      streak: row.streakCode ? `${row.streakCode}${row.streakCount ?? ''}` : undefined,
      lastTen: StatFormat.record(
        row.l10Wins,
        row.l10Losses,
        row.l10OtLosses,
      ),
      home: StatFormat.record(
        row.homeWins,
        row.homeLosses,
        row.homeOtLosses,
      ),
      road: StatFormat.record(
        row.roadWins,
        row.roadLosses,
        row.roadOtLosses,
      ),
      clinched: row.clinchIndicator,
      clinchStatus: row.clinchIndicator ? GetStandingsTool.CLINCH[row.clinchIndicator] : undefined,
    };
  }
}
