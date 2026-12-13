// Local Imports
import { CachePolicy } from '../nhl/cache-policy';
import { SeasonResolver } from './season-resolver';
import { ResolveError } from './resolve-error';
import { TextMatcher } from './text-matcher';

// Types
import type {
  StatsTeam,
  Standing,
} from '../nhl/schemas/league-schemas';
import type { StatsApi } from '../nhl/stats-api';
import type { WebApi } from '../nhl/web-api';

/**
 * A team the resolver knows about.
 */
export interface TeamInfo {
  /**
   * Three-letter abbreviation such as `TOR`.
   */
  abbrev: string;

  /**
   * Full name such as `Toronto Maple Leafs`.
   */
  name: string;

  /**
   * True for the current 32 teams; false for relocated or defunct ones.
   */
  active: boolean;

  /**
   * Division name, for active teams.
   */
  division?: string;

  /**
   * Conference name, for active teams.
   */
  conference?: string;
}

/**
 * A team plus every normalized string it answers to.
 */
interface TeamEntry {
  /**
   * The team.
   */
  team: TeamInfo;

  /**
   * Normalized names and aliases.
   */
  keys: string[];
}

/**
 * Maps team names, cities, nicknames and abbreviations to NHL teams.
 */
export class TeamResolver {
  /**
   * Nicknames and historical names the NHL doesn't supply, by abbreviation.
   */
  static readonly ALIASES: Readonly<Record<string, string[]>> = {
    ANA: [
      'mighty ducks',
    ],
    ARI: [
      'coyotes',
      'yotes',
      'arizona',
    ],
    CAR: [
      'canes',
    ],
    CBJ: [
      'jackets',
      'cbj',
    ],
    CHI: [
      'hawks',
    ],
    COL: [
      'avs',
    ],
    DET: [
      'wings',
    ],
    MTL: [
      'habs',
    ],
    NJD: [
      'new jersey',
    ],
    NSH: [
      'preds',
    ],
    NYI: [
      'isles',
      'isle',
    ],
    PIT: [
      'pens',
    ],
    OTT: [
      'sens',
    ],
    TBL: [
      'bolts',
      'tampa',
    ],
    TOR: [
      'leafs',
    ],
    UTA: [
      'utah hockey club',
    ],
    VAN: [
      'nucks',
    ],
    VGK: [
      'knights',
      'vegas',
    ],
    WSH: [
      'caps',
    ],
  };

  /**
   * First and last seasons (by start year) for franchises that started, moved or folded in the modern era, with the team that replaced them.
   */
  static readonly HISTORY: Readonly<Record<string, { first?: number, last?: number, successor?: string }>> = {
    ARI: {
      first: 2014,
      last: 2023,
      successor: 'UTA',
    },
    ATL: {
      first: 1999,
      last: 2010,
      successor: 'WPG',
    },
    CAR: {
      first: 1997,
    },
    CBJ: {
      first: 2000,
    },
    COL: {
      first: 1995,
    },
    DAL: {
      first: 1993,
    },
    HFD: {
      first: 1979,
      last: 1996,
      successor: 'CAR',
    },
    MIN: {
      first: 2000,
    },
    MNS: {
      first: 1967,
      last: 1992,
      successor: 'DAL',
    },
    NSH: {
      first: 1998,
    },
    PHX: {
      first: 1996,
      last: 2013,
      successor: 'ARI',
    },
    QUE: {
      first: 1979,
      last: 1994,
      successor: 'COL',
    },
    SEA: {
      first: 2021,
    },
    UTA: {
      first: 2024,
    },
    VGK: {
      first: 2017,
    },
    WIN: {
      first: 1979,
      last: 1995,
      successor: 'PHX',
    },
    WPG: {
      first: 2011,
    },
  };

  /**
   * Throws a helpful error when a team didn't play in a season.
   *
   * @param {TeamInfo} team The team.
   * @param {number} season NHL season ID, e.g. 20232024.
   */
  static checkSeason(
    team: TeamInfo,
    season: number,
  ): void {
    const history = TeamResolver.HISTORY[team.abbrev];
    const start = Math.floor(season / 10000);
    if (!history) {
      return;
    }

    if (history.first !== undefined && start < history.first) {
      const predecessor = Object.entries(TeamResolver.HISTORY).find(([
        ,
        entry,
      ]: [string, { successor?: string }]): boolean => (entry.successor === team.abbrev))?.[0];

      throw new ResolveError(`${team.abbrev} didn't play in ${SeasonResolver.label(season)}; its first season was ${SeasonResolver.label(TeamResolver.seasonId(history.first))}.${predecessor ? ` Before that the franchise was ${predecessor}.` : ''}`);
    }

    if (history.last !== undefined && start > history.last) {
      throw new ResolveError(`${team.abbrev} didn't play in ${SeasonResolver.label(season)}; its last season was ${SeasonResolver.label(TeamResolver.seasonId(history.last))}.${history.successor ? ` The franchise is now ${history.successor}.` : ''}`);
    }
  }

  /**
   * Converts a season start year to an NHL season ID.
   *
   * @param {number} startYear e.g. 2023.
   * @returns {number} e.g. 20232024.
   */
  private static seasonId(startYear: number): number {
    return startYear * 10000 + startYear + 1;
  }

  /**
   * The built team list and when it was built.
   */
  private cached?: {
    builtAt: number;
    entries: Promise<TeamEntry[]>;
  };

  /**
   * Creates a resolver.
   *
   * @param {WebApi} web Web API, for current teams from the standings.
   * @param {StatsApi} stats Stats API, for historical franchises.
   * @param {() => number} [now = Date.now] Clock.
   */
  constructor(
    private readonly web: WebApi,
    private readonly stats: StatsApi,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Every known team, current teams first.
   *
   * @returns {Promise<TeamInfo[]>} Teams.
   */
  async teams(): Promise<TeamInfo[]> {
    return (await this.entries()).map((entry: TeamEntry): TeamInfo => (entry.team));
  }

  /**
   * Resolves a team name, city, nickname or abbreviation.
   *
   * @param {string} input What the caller typed, e.g. `Leafs`, `Toronto` or `tor`.
   * @returns {Promise<TeamInfo>} The matching team.
   */
  async resolve(input: string): Promise<TeamInfo> {
    const query = TextMatcher.normalize(input);
    if (!query) {
      throw new ResolveError('Team is empty. Pass a team abbreviation such as TOR, or a name such as Maple Leafs.');
    }

    const entries = await this.entries();

    const byAbbrev = entries.filter((entry: TeamEntry): boolean => (entry.team.abbrev.toLowerCase() === query));
    if (byAbbrev.length) {
      return TeamResolver.pick(
        input,
        byAbbrev,
      );
    }

    const exact = entries.filter((entry: TeamEntry): boolean => (entry.keys.includes(query)));
    if (exact.length) {
      return TeamResolver.pick(
        input,
        exact,
      );
    }

    const partial = entries.filter((entry: TeamEntry): boolean => (entry.keys.some((key: string): boolean => (TextMatcher.containsWords(
      key,
      query,
    )))));
    if (partial.length) {
      return TeamResolver.pick(
        input,
        partial,
      );
    }

    throw new ResolveError(
      `No NHL team matches "${input}". Use a three-letter abbreviation such as TOR, or a full name such as Toronto Maple Leafs.`,
      entries.filter((entry: TeamEntry): boolean => (entry.team.active))
        .map((entry: TeamEntry): string => (TeamResolver.describe(entry.team))),
    );
  }

  /**
   * Chooses one team from a set of matches, preferring current teams.
   *
   * @param {string} input Original input, for the error message.
   * @param {TeamEntry[]} matches Matching teams.
   * @returns {TeamInfo} The single best match.
   */
  private static pick(
    input: string,
    matches: TeamEntry[],
  ): TeamInfo {
    const active = matches.filter((entry: TeamEntry): boolean => (entry.team.active));
    const pool = active.length ? active : matches;

    if (pool.length === 1) {
      return pool[0]!.team;
    }

    const candidates = pool.map((entry: TeamEntry): string => (TeamResolver.describe(entry.team)));

    throw new ResolveError(
      `"${input}" matches more than one team: ${candidates.join('; ')}. Pass the abbreviation of the one you mean.`,
      candidates,
    );
  }

  /**
   * Formats a team for messages.
   *
   * @param {TeamInfo} team Team to describe.
   * @returns {string} e.g. `NYR (New York Rangers)`.
   */
  private static describe(team: TeamInfo): string {
    return `${team.abbrev} (${team.name})`;
  }

  /**
   * Returns the team list, rebuilding it once a day.
   *
   * @returns {Promise<TeamEntry[]>} Teams with their match keys.
   */
  private entries(): Promise<TeamEntry[]> {
    const now = this.now();

    if (!this.cached || now - this.cached.builtAt >= CachePolicy.FINAL) {
      const entries = this.build();

      this.cached = {
        builtAt: now,
        entries,
      };
      entries.catch((): void => {
        this.cached = undefined;
      });
    }

    return this.cached.entries;
  }

  /**
   * Builds the team list from current standings plus the historical franchise list.
   *
   * @returns {Promise<TeamEntry[]>} Teams with their match keys.
   */
  private async build(): Promise<TeamEntry[]> {
    const [
      standings,
      franchises,
    ] = await Promise.all([
      this.web.standings('now'),
      this.stats.teams(),
    ]);

    const active = standings.data.standings.map((row: Standing): TeamEntry => (TeamResolver.fromStanding(row)));
    const activeAbbrevs = new Set(active.map((entry: TeamEntry): string => (entry.team.abbrev)));
    const historical = new Map<string, TeamEntry>();

    for (const franchise of franchises.data) {
      if (activeAbbrevs.has(franchise.triCode)) {
        const entry = active.find((candidate: TeamEntry): boolean => (candidate.team.abbrev === franchise.triCode))!;

        TeamResolver.addKey(
          entry,
          franchise.fullName,
        );
        continue;
      }

      if (!historical.has(franchise.triCode)) {
        historical.set(
          franchise.triCode,
          TeamResolver.fromFranchise(franchise),
        );
      }
    }

    return [
      ...active,
      ...historical.values(),
    ];
  }

  /**
   * Builds an entry for a current team.
   *
   * @param {Standing} row Standings row.
   * @returns {TeamEntry} The entry.
   */
  private static fromStanding(row: Standing): TeamEntry {
    const entry: TeamEntry = {
      team: {
        abbrev: row.teamAbbrev.default,
        name: row.teamName.default,
        active: true,
        division: row.divisionName,
        conference: row.conferenceName,
      },
      keys: [],
    };

    TeamResolver.addKey(
      entry,
      row.teamName.default,
    );
    TeamResolver.addKey(
      entry,
      row.teamCommonName?.default,
    );
    TeamResolver.addKey(
      entry,
      row.placeName?.default,
    );

    for (const alias of TeamResolver.ALIASES[entry.team.abbrev] ?? []) {
      TeamResolver.addKey(
        entry,
        alias,
      );
    }

    return entry;
  }

  /**
   * Builds an entry for a relocated or defunct team.
   *
   * @param {StatsTeam} franchise Stats API team.
   * @returns {TeamEntry} The entry.
   */
  private static fromFranchise(franchise: StatsTeam): TeamEntry {
    const entry: TeamEntry = {
      team: {
        abbrev: franchise.triCode,
        name: franchise.fullName,
        active: false,
      },
      keys: [],
    };

    TeamResolver.addKey(
      entry,
      franchise.fullName,
    );

    for (const alias of TeamResolver.ALIASES[franchise.triCode] ?? []) {
      TeamResolver.addKey(
        entry,
        alias,
      );
    }

    return entry;
  }

  /**
   * Adds a normalized key to an entry, skipping blanks and duplicates.
   *
   * @param {TeamEntry} entry Entry to extend.
   * @param {string | undefined} value Name or alias.
   */
  private static addKey(
    entry: TeamEntry,
    value: string | undefined,
  ): void {
    const key = value ? TextMatcher.normalize(value) : '';

    if (key && !entry.keys.includes(key)) {
      entry.keys.push(key);
    }
  }
}
