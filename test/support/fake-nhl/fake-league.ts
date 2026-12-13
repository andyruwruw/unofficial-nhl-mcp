// Local Imports
import { FakeRandom } from './fake-random';

/**
 * A playing position.
 */
export type Position = 'C' | 'L' | 'R' | 'D' | 'G';

/**
 * How a final game ended.
 */
export type EndedIn = 'REG' | 'OT' | 'SO';

/**
 * A team in the fake league. Team identities match the real NHL so name resolution can be tested; everything else is invented.
 */
export interface FakeTeam {
  /**
   * Team ID.
   */
  id: number;

  /**
   * Three-letter abbreviation.
   */
  abbrev: string;

  /**
   * City or region, e.g. "Toronto".
   */
  place: string;

  /**
   * Nickname, e.g. "Maple Leafs".
   */
  common: string;

  /**
   * Full name.
   */
  name: string;

  /**
   * Division name.
   */
  division: string;

  /**
   * Conference name.
   */
  conference: string;
}

/**
 * An invented player.
 */
export interface FakePlayer {
  /**
   * Player ID.
   */
  id: number;

  /**
   * First name.
   */
  first: string;

  /**
   * Last name.
   */
  last: string;

  /**
   * Position.
   */
  position: Position;

  /**
   * Current team, unset for retired players.
   */
  team?: string;

  /**
   * Whether the player is active.
   */
  active: boolean;

  /**
   * Sweater number.
   */
  number: number;

  /**
   * Birth date, YYYY-MM-DD.
   */
  birthDate: string;

  /**
   * Birth city.
   */
  birthCity: string;

  /**
   * Three-letter country code.
   */
  country: string;

  /**
   * Height in inches.
   */
  height: number;

  /**
   * Weight in pounds.
   */
  weight: number;

  /**
   * Shooting or catching hand.
   */
  shoots: 'L' | 'R';

  /**
   * Draft selection, if drafted.
   */
  draft?: {
    year: number;
    team: string;
    round: number;
    pick: number;
    overall: number;
  };

  /**
   * Last date the player dressed, for a player who is out of the lineup.
   */
  lastGame?: string;

  /**
   * Last team and season, for a retired player.
   */
  retired?: {
    team: string;
    season: number;
  };
}

/**
 * A scheduled or finished game.
 */
export interface FakeGame {
  /**
   * Game ID.
   */
  id: number;

  /**
   * Season ID.
   */
  season: number;

  /**
   * 1 preseason, 2 regular season, 3 playoffs.
   */
  gameType: 1 | 2 | 3;

  /**
   * Game date in the NHL's time zone.
   */
  date: string;

  /**
   * Away team abbreviation.
   */
  away: string;

  /**
   * Home team abbreviation.
   */
  home: string;
}

/**
 * A goal.
 */
export interface FakeGoal {
  /**
   * Period number; 4 is overtime.
   */
  period: number;

  /**
   * Time elapsed in the period.
   */
  time: string;

  /**
   * Scoring team.
   */
  team: string;

  /**
   * Scorer ID.
   */
  scorer: number;

  /**
   * Assisting player IDs.
   */
  assists: number[];

  /**
   * Strength.
   */
  strength: 'ev' | 'pp' | 'sh';

  /**
   * Shot type.
   */
  shotType: string;

  /**
   * Away score after the goal.
   */
  awayScore: number;

  /**
   * Home score after the goal.
   */
  homeScore: number;
}

/**
 * A penalty.
 */
export interface FakePenalty {
  /**
   * Period number.
   */
  period: number;

  /**
   * Time elapsed in the period.
   */
  time: string;

  /**
   * Penalized team.
   */
  team: string;

  /**
   * NHL penalty type code.
   */
  type: 'MIN' | 'BEN';

  /**
   * Infraction.
   */
  descKey: string;

  /**
   * Minutes.
   */
  duration: number;

  /**
   * Player who took it; unset for a bench minor.
   */
  player?: number;

  /**
   * Player who drew it.
   */
  drawnBy?: number;

  /**
   * Player who served a bench minor.
   */
  servedBy?: number;
}

/**
 * A shootout attempt.
 */
export interface FakeShootoutAttempt {
  /**
   * Order of the attempt.
   */
  sequence: number;

  /**
   * Shooting team.
   */
  team: string;

  /**
   * Shooter ID.
   */
  player: number;

  /**
   * Whether it went in.
   */
  scored: boolean;

  /**
   * Whether it decided the shootout.
   */
  gameWinner: boolean;
}

/**
 * One player's stats in one game.
 */
export interface FakeLine {
  /**
   * Player ID.
   */
  playerId: number;

  /**
   * Player's team.
   */
  team: string;

  /**
   * Goals.
   */
  goals: number;

  /**
   * Assists.
   */
  assists: number;

  /**
   * Power play goals.
   */
  powerPlayGoals: number;

  /**
   * Power play points.
   */
  powerPlayPoints: number;

  /**
   * Shorthanded goals.
   */
  shorthandedGoals: number;

  /**
   * Game-winning goals.
   */
  gameWinningGoals: number;

  /**
   * Overtime goals.
   */
  otGoals: number;

  /**
   * Plus-minus.
   */
  plusMinus: number;

  /**
   * Penalty minutes.
   */
  pim: number;

  /**
   * Shots on goal.
   */
  shots: number;

  /**
   * Hits.
   */
  hits: number;

  /**
   * Blocked shots.
   */
  blockedShots: number;

  /**
   * Giveaways.
   */
  giveaways: number;

  /**
   * Takeaways.
   */
  takeaways: number;

  /**
   * Faceoff win rate, centres only.
   */
  faceoffPct?: number;

  /**
   * Time on ice in seconds.
   */
  toi: number;

  /**
   * Shifts.
   */
  shifts: number;

  /**
   * Goalies: whether this goalie started.
   */
  starter?: boolean;

  /**
   * Goalies: shots faced.
   */
  shotsAgainst?: number;

  /**
   * Goalies: goals allowed.
   */
  goalsAgainst?: number;

  /**
   * Goalies: W, L or O.
   */
  decision?: 'W' | 'L' | 'O';
}

/**
 * Everything that happened in a final game.
 */
export interface FakeResult {
  /**
   * The game.
   */
  game: FakeGame;

  /**
   * Final away score, counting a shootout win as a goal.
   */
  awayScore: number;

  /**
   * Final home score.
   */
  homeScore: number;

  /**
   * How it ended.
   */
  endedIn: EndedIn;

  /**
   * Away shots on goal.
   */
  awaySog: number;

  /**
   * Home shots on goal.
   */
  homeSog: number;

  /**
   * Dressed player IDs by side: forwards, then defense, then goalies.
   */
  dressed: Record<'away' | 'home', number[]>;

  /**
   * Goals in order.
   */
  goals: FakeGoal[];

  /**
   * Penalties in order.
   */
  penalties: FakePenalty[];

  /**
   * Shootout attempts, if it went to a shootout.
   */
  shootout: FakeShootoutAttempt[];

  /**
   * Player lines by player ID.
   */
  lines: Map<number, FakeLine>;
}

/**
 * A team's standings row.
 */
export interface FakeStanding {
  /**
   * The team.
   */
  team: FakeTeam;

  /**
   * Games played.
   */
  gamesPlayed: number;

  /**
   * Wins.
   */
  wins: number;

  /**
   * Regulation losses.
   */
  losses: number;

  /**
   * Overtime and shootout losses.
   */
  otLosses: number;

  /**
   * Points.
   */
  points: number;

  /**
   * Regulation wins.
   */
  regulationWins: number;

  /**
   * Regulation and overtime wins.
   */
  regulationPlusOtWins: number;

  /**
   * Goals for.
   */
  goalFor: number;

  /**
   * Goals against.
   */
  goalAgainst: number;

  /**
   * Results in order: W, L or OT.
   */
  results: ('W' | 'L' | 'OT')[];

  /**
   * Home results.
   */
  home: ('W' | 'L' | 'OT')[];

  /**
   * Road results.
   */
  road: ('W' | 'L' | 'OT')[];
}

/**
 * An invented NHL season, built deterministically: real team identities, fake players, a round-robin schedule and random results. Today is fixed at 2026-12-11, a third of the way through the 2026-27 season.
 */
export class FakeLeague {
  /**
   * The fake "today": games before it are final, games on or after it are scheduled.
   */
  static readonly TODAY = '2026-12-11';

  /**
   * Current season.
   */
  static readonly SEASON = 20262027;

  /**
   * Teams: abbreviation, place, nickname, division.
   */
  private static readonly TEAM_TABLE: readonly (readonly [string, string, string, string])[] = [
    ['BOS', 'Boston', 'Bruins', 'Atlantic'],
    ['BUF', 'Buffalo', 'Sabres', 'Atlantic'],
    ['DET', 'Detroit', 'Red Wings', 'Atlantic'],
    ['FLA', 'Florida', 'Panthers', 'Atlantic'],
    ['MTL', 'Montréal', 'Canadiens', 'Atlantic'],
    ['OTT', 'Ottawa', 'Senators', 'Atlantic'],
    ['TBL', 'Tampa Bay', 'Lightning', 'Atlantic'],
    ['TOR', 'Toronto', 'Maple Leafs', 'Atlantic'],
    ['CAR', 'Carolina', 'Hurricanes', 'Metropolitan'],
    ['CBJ', 'Columbus', 'Blue Jackets', 'Metropolitan'],
    ['NJD', 'New Jersey', 'Devils', 'Metropolitan'],
    ['NYI', 'New York', 'Islanders', 'Metropolitan'],
    ['NYR', 'New York', 'Rangers', 'Metropolitan'],
    ['PHI', 'Philadelphia', 'Flyers', 'Metropolitan'],
    ['PIT', 'Pittsburgh', 'Penguins', 'Metropolitan'],
    ['WSH', 'Washington', 'Capitals', 'Metropolitan'],
    ['CHI', 'Chicago', 'Blackhawks', 'Central'],
    ['COL', 'Colorado', 'Avalanche', 'Central'],
    ['DAL', 'Dallas', 'Stars', 'Central'],
    ['MIN', 'Minnesota', 'Wild', 'Central'],
    ['NSH', 'Nashville', 'Predators', 'Central'],
    ['STL', 'St. Louis', 'Blues', 'Central'],
    ['UTA', 'Utah', 'Mammoth', 'Central'],
    ['WPG', 'Winnipeg', 'Jets', 'Central'],
    ['ANA', 'Anaheim', 'Ducks', 'Pacific'],
    ['CGY', 'Calgary', 'Flames', 'Pacific'],
    ['EDM', 'Edmonton', 'Oilers', 'Pacific'],
    ['LAK', 'Los Angeles', 'Kings', 'Pacific'],
    ['SEA', 'Seattle', 'Kraken', 'Pacific'],
    ['SJS', 'San Jose', 'Sharks', 'Pacific'],
    ['VAN', 'Vancouver', 'Canucks', 'Pacific'],
    ['VGK', 'Vegas', 'Golden Knights', 'Pacific'],
  ];

  /**
   * Former franchise names, for the stats API team list.
   */
  static readonly FORMER_TEAMS: readonly (readonly [string, string])[] = [
    ['ARI', 'Arizona Coyotes'],
    ['PHX', 'Phoenix Coyotes'],
    ['HFD', 'Hartford Whalers'],
    ['WIN', 'Winnipeg Jets'],
    ['ATL', 'Atlanta Thrashers'],
    ['QUE', 'Quebec Nordiques'],
    ['MNS', 'Minnesota North Stars'],
    ['UTA', 'Utah Hockey Club'],
  ];

  /**
   * Players with fixed identities that the tests refer to by name.
   */
  private static readonly FEATURED: readonly Omit<FakePlayer, 'number' | 'birthCity' | 'weight' | 'active'>[] = [
    {
      id: 8990001,
      first: 'Alex',
      last: 'Mercer',
      position: 'C',
      team: 'EDM',
      birthDate: '1997-01-13',
      country: 'CAN',
      height: 74,
      shoots: 'L',
      draft: {
        year: 2015,
        team: 'EDM',
        round: 1,
        pick: 1,
        overall: 1,
      },
    },
    {
      id: 8990002,
      first: 'Viktor',
      last: 'Hallberg',
      position: 'G',
      team: 'NYR',
      birthDate: '1995-12-30',
      country: 'SWE',
      height: 73,
      shoots: 'L',
      lastGame: '2026-10-09',
    },
    {
      id: 8990003,
      first: 'Kyle',
      last: 'Brennan',
      position: 'D',
      team: 'VAN',
      birthDate: '1999-10-14',
      country: 'USA',
      height: 70,
      shoots: 'L',
    },
    {
      id: 8990004,
      first: 'Owen',
      last: 'Brennan',
      position: 'C',
      team: 'NJD',
      birthDate: '2001-05-14',
      country: 'USA',
      height: 71,
      shoots: 'L',
    },
    {
      id: 8990005,
      first: 'Liam',
      last: 'Brennan',
      position: 'D',
      team: 'NJD',
      birthDate: '2003-09-09',
      country: 'USA',
      height: 74,
      shoots: 'L',
    },
    {
      id: 8990006,
      first: 'Erik',
      last: 'Lund',
      position: 'C',
      team: 'VAN',
      birthDate: '1998-11-12',
      country: 'SWE',
      height: 74,
      shoots: 'L',
    },
    {
      id: 8990007,
      first: 'Erik',
      last: 'Lund',
      position: 'D',
      team: 'CBJ',
      birthDate: '2004-02-17',
      country: 'SWE',
      height: 77,
      shoots: 'L',
    },
  ];

  /**
   * Retired players with the featured surnames, so name searches return a mix of active and inactive players.
   */
  private static readonly RETIRED: readonly (readonly [string, string, string, number])[] = [
    ['Tom', 'Mercer', 'EDM', 19951996],
    ['Art', 'Brennan', 'BOS', 19591960],
    ['Bill', 'Brennan', 'DET', 19641965],
    ['Carl', 'Brennan', 'CHI', 19711972],
    ['Dave', 'Brennan', 'PIT', 19781979],
    ['Ed', 'Brennan', 'HFD', 19851986],
    ['Fred', 'Brennan', 'QUE', 19891990],
    ['Gord', 'Brennan', 'MNS', 19921993],
    ['Hal', 'Brennan', 'WIN', 19951996],
    ['Ian', 'Brennan', 'ATL', 20052006],
    ['Jim', 'Brennan', 'PHX', 20102011],
  ];

  /**
   * Roster size by position.
   */
  private static readonly QUOTA: Readonly<Record<Position, number>> = {
    C: 5,
    L: 4,
    R: 4,
    D: 7,
    G: 3,
  };

  /**
   * First names for generated players.
   */
  private static readonly FIRST_NAMES = ['Aaron', 'Ben', 'Caleb', 'Dylan', 'Eli', 'Felix', 'Gavin', 'Henry', 'Isaac', 'Jonas', 'Kevin', 'Lucas', 'Mason', 'Noah', 'Oscar', 'Parker', 'Quentin', 'Ryan', 'Simon', 'Theo', 'Victor', 'Wyatt', 'Adam', 'Brady', 'Colin', 'Derek', 'Ethan', 'Finn', 'Grant', 'Hugo'];

  /**
   * Last names for generated players.
   */
  private static readonly LAST_NAMES = ['Ashford', 'Bellamy', 'Carrow', 'Dunmore', 'Ellery', 'Fairbank', 'Galloway', 'Hollis', 'Ingram', 'Jessop', 'Kettering', 'Lowell', 'Marlow', 'Norcott', 'Oakes', 'Pembrook', 'Quill', 'Radley', 'Stanwick', 'Thorne', 'Underhill', 'Vance', 'Whitlock', 'Yardley', 'Ainsley', 'Brockett', 'Colter', 'Draycott', 'Everly', 'Fenwick', 'Grimsby', 'Halloway', 'Kingsley', 'Lockhart', 'Merrow', 'Northam', 'Penrose', 'Rowntree', 'Selwyn', 'Tolland'];

  /**
   * Birth cities for generated players.
   */
  private static readonly CITIES = ['Northfield', 'Riverton', 'Lakeside', 'Millbrook', 'Westport', 'Ashby', 'Fairview', 'Glenwood'];

  /**
   * Countries for generated players, weighted by repetition.
   */
  private static readonly COUNTRIES = ['CAN', 'CAN', 'CAN', 'CAN', 'USA', 'USA', 'USA', 'SWE', 'FIN', 'CZE', 'SVK', 'SUI'];

  /**
   * Regular-season goal counts, weighted by repetition.
   */
  private static readonly SCORES = [0, 1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 6];

  /**
   * Shot types.
   */
  private static readonly SHOT_TYPES = ['wrist', 'snap', 'slap', 'backhand', 'tip-in', 'deflected'];

  /**
   * Minor penalty infractions.
   */
  private static readonly INFRACTIONS = ['tripping', 'hooking', 'holding', 'slashing', 'roughing', 'interference', 'high-sticking'];

  /**
   * Date of the first regular-season game day.
   */
  private static readonly OPENING_DAY = '2026-10-07';

  /**
   * Preseason game days.
   */
  private static readonly PRESEASON_DAYS = ['2026-09-26', '2026-09-28'];

  /**
   * Regular-season games per team.
   */
  private static readonly GAMES_PER_TEAM = 82;

  /**
   * Lazily built data.
   */
  private static cache?: {
    teams: FakeTeam[];
    players: FakePlayer[];
    games: FakeGame[];
    results: Map<number, FakeResult>;
  };

  /**
   * Every active team.
   *
   * @returns {FakeTeam[]} The teams in league order.
   */
  static teams(): FakeTeam[] {
    return FakeLeague.data().teams;
  }

  /**
   * One team.
   *
   * @param {string} abbrev Abbreviation.
   * @returns {FakeTeam | undefined} The team.
   */
  static team(abbrev: string): FakeTeam | undefined {
    return FakeLeague.teams().find((team: FakeTeam): boolean => (team.abbrev === abbrev));
  }

  /**
   * Every player, active and retired.
   *
   * @returns {FakePlayer[]} The players, retired ones first.
   */
  static players(): FakePlayer[] {
    return FakeLeague.data().players;
  }

  /**
   * One player.
   *
   * @param {number} id Player ID.
   * @returns {FakePlayer | undefined} The player.
   */
  static player(id: number): FakePlayer | undefined {
    return FakeLeague.players().find((player: FakePlayer): boolean => (player.id === id));
  }

  /**
   * A team's current roster.
   *
   * @param {string} abbrev Team abbreviation.
   * @returns {FakePlayer[]} Its players.
   */
  static roster(abbrev: string): FakePlayer[] {
    return FakeLeague.players().filter((player: FakePlayer): boolean => (player.team === abbrev));
  }

  /**
   * Every game this season, preseason included, in order.
   *
   * @returns {FakeGame[]} The games.
   */
  static games(): FakeGame[] {
    return FakeLeague.data().games;
  }

  /**
   * One game.
   *
   * @param {number} id Game ID.
   * @returns {FakeGame | undefined} The game.
   */
  static game(id: number): FakeGame | undefined {
    return FakeLeague.games().find((game: FakeGame): boolean => (game.id === id));
  }

  /**
   * Whether a game has been played.
   *
   * @param {FakeGame} game The game.
   * @returns {boolean} True when it is before today.
   */
  static isFinal(game: FakeGame): boolean {
    return game.date < FakeLeague.TODAY;
  }

  /**
   * The result of a final game.
   *
   * @param {FakeGame} game The game.
   * @returns {FakeResult | undefined} Its result, or undefined if it hasn't been played.
   */
  static result(game: FakeGame): FakeResult | undefined {
    if (!FakeLeague.isFinal(game)) {
      return undefined;
    }

    const results = FakeLeague.data().results;
    let result = results.get(game.id);

    if (!result) {
      result = FakeLeague.play(game);
      results.set(
        game.id,
        result,
      );
    }

    return result;
  }

  /**
   * Standings from regular-season games played before a date.
   *
   * @param {string} before Cutoff date; games on it are left out.
   * @returns {FakeStanding[]} One row per team, in league order.
   */
  static standings(before: string): FakeStanding[] {
    const rows = new Map(FakeLeague.teams().map((team: FakeTeam): [string, FakeStanding] => ([
      team.abbrev,
      {
        team,
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
        otLosses: 0,
        points: 0,
        regulationWins: 0,
        regulationPlusOtWins: 0,
        goalFor: 0,
        goalAgainst: 0,
        results: [],
        home: [],
        road: [],
      },
    ])));

    for (const game of FakeLeague.games()) {
      const result = game.gameType === 2 && game.date < before ? FakeLeague.result(game) : undefined;
      if (!result) {
        continue;
      }

      for (const side of ['away', 'home'] as const) {
        const row = rows.get(game[side])!;
        const scored = side === 'away' ? result.awayScore : result.homeScore;
        const allowed = side === 'away' ? result.homeScore : result.awayScore;
        const outcome = scored > allowed ? 'W' : (result.endedIn === 'REG' ? 'L' : 'OT');

        row.gamesPlayed++;
        row.goalFor += scored;
        row.goalAgainst += allowed;
        row.results.push(outcome);
        row[side === 'home' ? 'home' : 'road'].push(outcome);

        if (outcome === 'W') {
          row.wins++;
          row.points += 2;
          row.regulationWins += result.endedIn === 'REG' ? 1 : 0;
          row.regulationPlusOtWins += result.endedIn === 'SO' ? 0 : 1;
        } else if (outcome === 'L') {
          row.losses++;
        } else {
          row.otLosses++;
          row.points++;
        }
      }
    }

    return [...rows.values()].sort((a: FakeStanding, b: FakeStanding): number => (FakeLeague.compare(
      a,
      b,
    )));
  }

  /**
   * Orders standings rows: points, then fewer games played, regulation wins, regulation and overtime wins, goal differential.
   *
   * @param {FakeStanding} a First row.
   * @param {FakeStanding} b Second row.
   * @returns {number} Sort order.
   */
  static compare(
    a: FakeStanding,
    b: FakeStanding,
  ): number {
    return b.points - a.points
      || a.gamesPlayed - b.gamesPlayed
      || b.regulationWins - a.regulationWins
      || b.regulationPlusOtWins - a.regulationPlusOtWins
      || (b.goalFor - b.goalAgainst) - (a.goalFor - a.goalAgainst)
      || a.team.abbrev.localeCompare(b.team.abbrev);
  }

  /**
   * Adds days to a date.
   *
   * @param {string} date YYYY-MM-DD.
   * @param {number} days Days to add.
   * @returns {string} The new date.
   */
  static addDays(
    date: string,
    days: number,
  ): string {
    const next = new Date(`${date}T12:00:00Z`);

    next.setUTCDate(next.getUTCDate() + days);

    return next.toISOString().slice(
      0,
      10,
    );
  }

  /**
   * Builds and caches the league.
   *
   * @returns {NonNullable<typeof FakeLeague.cache>} The league.
   */
  private static data(): NonNullable<typeof FakeLeague.cache> {
    if (!FakeLeague.cache) {
      const teams = FakeLeague.TEAM_TABLE.map(([abbrev, place, common, division]: readonly [string, string, string, string], index: number): FakeTeam => ({
        id: index + 1,
        abbrev,
        place,
        common,
        name: `${place} ${common}`,
        division,
        conference: division === 'Atlantic' || division === 'Metropolitan' ? 'Eastern' : 'Western',
      }));

      FakeLeague.cache = {
        teams,
        players: FakeLeague.buildPlayers(teams),
        games: FakeLeague.buildGames(teams),
        results: new Map(),
      };
    }

    return FakeLeague.cache;
  }

  /**
   * Builds retired players, then each team's roster around the featured players.
   *
   * @param {FakeTeam[]} teams Teams.
   * @returns {FakePlayer[]} The players.
   */
  private static buildPlayers(teams: FakeTeam[]): FakePlayer[] {
    const players: FakePlayer[] = FakeLeague.RETIRED.map(([first, last, team, season]: readonly [string, string, string, number], index: number): FakePlayer => ({
      ...FakeLeague.generated(
        8_990_100 + index,
        'C',
        undefined,
      ),
      first,
      last,
      active: false,
      retired: {
        team,
        season,
      },
    }));

    for (const team of teams) {
      const numbers = new FakeRandom(
        'numbers',
        team.abbrev,
      ).shuffle(Array.from(
        {
          length: 98,
        },
        (_: unknown, index: number): number => (index + 1),
      ));
      let slot = 0;

      for (const [position, quota] of Object.entries(FakeLeague.QUOTA) as [Position, number][]) {
        const featured = FakeLeague.FEATURED.filter((player: Omit<FakePlayer, 'number' | 'birthCity' | 'weight' | 'active'>): boolean => (player.team === team.abbrev && player.position === position));

        for (let index = 0; index < quota; index++) {
          const id = 8_900_000 + (team.id * 100) + slot;
          const base = FakeLeague.generated(
            id,
            position,
            team.abbrev,
          );
          const player = featured[index] ? {
            ...base,
            ...featured[index],
          } : base;

          players.push({
            ...player,
            number: numbers[slot]!,
          });
          slot++;
        }
      }
    }

    return players;
  }

  /**
   * A generated player.
   *
   * @param {number} id Player ID.
   * @param {Position} position Position.
   * @param {string | undefined} team Team abbreviation.
   * @returns {FakePlayer} The player.
   */
  private static generated(
    id: number,
    position: Position,
    team: string | undefined,
  ): FakePlayer {
    const random = new FakeRandom(
      'player',
      id,
    );
    const birthYear = random.int(
      1993,
      2006,
    );
    const drafted = random.chance(0.8);
    const round = random.int(
      1,
      7,
    );
    const pick = random.int(
      1,
      32,
    );

    return {
      id,
      first: random.pick(FakeLeague.FIRST_NAMES),
      last: random.pick(FakeLeague.LAST_NAMES),
      position,
      team,
      active: true,
      number: 0,
      birthDate: `${birthYear}-${String(random.int(
        1,
        12,
      )).padStart(
        2,
        '0',
      )}-${String(random.int(
        1,
        28,
      )).padStart(
        2,
        '0',
      )}`,
      birthCity: random.pick(FakeLeague.CITIES),
      country: random.pick(FakeLeague.COUNTRIES),
      height: position === 'G' ? random.int(
        73,
        78,
      ) : random.int(
        70,
        77,
      ),
      weight: random.int(
        175,
        225,
      ),
      shoots: random.chance(0.6) ? 'L' : 'R',
      draft: drafted ? {
        year: birthYear + 18,
        team: random.pick(FakeLeague.TEAM_TABLE)[0],
        round,
        pick,
        overall: ((round - 1) * 32) + pick,
      } : undefined,
    };
  }

  /**
   * Builds the schedule: two preseason days, then a round robin where half the league plays each day, so every team plays every other day.
   *
   * @param {FakeTeam[]} teams Teams.
   * @returns {FakeGame[]} The games.
   */
  private static buildGames(teams: FakeTeam[]): FakeGame[] {
    const abbrevs = teams.map((team: FakeTeam): string => (team.abbrev));
    const games: FakeGame[] = [];

    FakeLeague.PRESEASON_DAYS.forEach((date: string, round: number): void => {
      for (const [index, [away, home]] of FakeLeague.pairs(
        abbrevs,
        round + 7,
      ).entries()) {
        games.push({
          id: 2026010001 + (round * 16) + index,
          season: FakeLeague.SEASON,
          gameType: 1,
          date,
          away,
          home,
        });
      }
    });

    let number = 1;

    for (let round = 0; round < FakeLeague.GAMES_PER_TEAM; round++) {
      const pairs = FakeLeague.pairs(
        abbrevs,
        round,
      );

      for (const [half, start] of [0, 8].entries()) {
        for (const [away, home] of pairs.slice(
          start,
          start + 8,
        )) {
          games.push({
            id: 2026020000 + number++,
            season: FakeLeague.SEASON,
            gameType: 2,
            date: FakeLeague.addDays(
              FakeLeague.OPENING_DAY,
              (round * 2) + half,
            ),
            away,
            home,
          });
        }
      }
    }

    return games;
  }

  /**
   * One round of a circle-method round robin.
   *
   * @param {string[]} abbrevs Teams.
   * @param {number} round Round number.
   * @returns {[string, string][]} Away and home pairs.
   */
  private static pairs(
    abbrevs: string[],
    round: number,
  ): [string, string][] {
    const rest = abbrevs.slice(1);
    const shift = round % rest.length;
    const order = [
      abbrevs[0]!,
      ...rest.slice(shift),
      ...rest.slice(
        0,
        shift,
      ),
    ];
    const pairs: [string, string][] = [];

    for (let index = 0; index < order.length / 2; index++) {
      const first = order[index]!;
      const second = order[order.length - 1 - index]!;

      pairs.push((round + index) % 2 === 0 ? [first, second] : [second, first]);
    }

    return pairs;
  }

  /**
   * Plays a game: lineups, goals, penalties, a shootout if needed, and player lines.
   *
   * @param {FakeGame} game The game.
   * @returns {FakeResult} The result.
   */
  private static play(game: FakeGame): FakeResult {
    const random = new FakeRandom(
      'game',
      game.id,
    );
    const dressed = {
      away: FakeLeague.lineup(
        game.away,
        game.date,
        random,
      ),
      home: FakeLeague.lineup(
        game.home,
        game.date,
        random,
      ),
    };
    let away = random.pick(FakeLeague.SCORES);
    let home = random.pick(FakeLeague.SCORES);
    let endedIn: EndedIn = 'REG';
    const goals: FakeGoal[] = [];

    for (const [side, count] of [['away', away], ['home', home]] as const) {
      for (let index = 0; index < count; index++) {
        goals.push(FakeLeague.goal(
          game[side],
          dressed[side],
          random.int(
            1,
            3,
          ),
          random.clock(),
          random,
        ));
      }
    }

    let shootout: FakeShootoutAttempt[] = [];

    if (away === home) {
      if (random.chance(0.6)) {
        const side = random.chance(0.5) ? 'away' : 'home';

        endedIn = 'OT';
        goals.push(FakeLeague.goal(
          game[side],
          dressed[side],
          4,
          `0${random.int(
            0,
            4,
          )}:${String(random.int(
            0,
            59,
          )).padStart(
            2,
            '0',
          )}`,
          random,
        ));
      } else {
        endedIn = 'SO';
        shootout = FakeLeague.shootout(
          game,
          dressed,
          random,
        );
      }
    }

    goals.sort((a: FakeGoal, b: FakeGoal): number => (a.period - b.period || a.time.localeCompare(b.time)));

    let awayRunning = 0;
    let homeRunning = 0;

    for (const goal of goals) {
      awayRunning += goal.team === game.away ? 1 : 0;
      homeRunning += goal.team === game.home ? 1 : 0;
      goal.awayScore = awayRunning;
      goal.homeScore = homeRunning;
    }

    away = awayRunning;
    home = homeRunning;
    if (endedIn === 'SO') {
      const winner = shootout.find((attempt: FakeShootoutAttempt): boolean => (attempt.gameWinner))!.team;

      away += winner === game.away ? 1 : 0;
      home += winner === game.home ? 1 : 0;
    }

    const penalties = FakeLeague.penalties(
      game,
      dressed,
      random,
    );
    const lines = FakeLeague.lines(
      game,
      dressed,
      goals,
      penalties,
      {
        away,
        home,
        endedIn,
      },
      random,
    );
    const sog = (team: string): number => ([...lines.values()].filter((line: FakeLine): boolean => (line.team === team && line.shotsAgainst === undefined))
      .reduce((total: number, line: FakeLine): number => (total + line.shots), 0));

    return {
      game,
      awayScore: away,
      homeScore: home,
      endedIn,
      awaySog: sog(game.away),
      homeSog: sog(game.home),
      dressed,
      goals,
      penalties,
      shootout,
      lines,
    };
  }

  /**
   * Picks a team's lineup: 12 forwards, 6 defense and 2 goalies, leaving out anyone out of the lineup by that date.
   *
   * @param {string} team Team abbreviation.
   * @param {string} date Game date.
   * @param {FakeRandom} random Random stream.
   * @returns {number[]} Player IDs: forwards, defense, then goalies with the starter first.
   */
  private static lineup(
    team: string,
    date: string,
    random: FakeRandom,
  ): number[] {
    const available = FakeLeague.roster(team).filter((player: FakePlayer): boolean => (!player.lastGame || date <= player.lastGame));
    const ids = (positions: Position[], count: number): number[] => (random.shuffle(available.filter((player: FakePlayer): boolean => (positions.includes(player.position))))
      .slice(
        0,
        count,
      )
      .map((player: FakePlayer): number => (player.id)));
    const goalies = available.filter((player: FakePlayer): boolean => (player.position === 'G'))
      .map((player: FakePlayer): number => (player.id));

    return [
      ...ids(
        ['C', 'L', 'R'],
        12,
      ),
      ...ids(
        ['D'],
        6,
      ),
      ...(random.chance(0.7) ? goalies.slice(
        0,
        2,
      ) : goalies.slice(
        1,
        3,
      )),
    ];
  }

  /**
   * Skaters in a lineup.
   *
   * @param {number[]} lineup Player IDs.
   * @returns {number[]} The skaters.
   */
  private static skaters(lineup: number[]): number[] {
    return lineup.slice(
      0,
      18,
    );
  }

  /**
   * A goal with a random scorer and assists. Scores are filled in once goals are sorted.
   *
   * @param {string} team Scoring team.
   * @param {number[]} lineup Scoring team's lineup.
   * @param {number} period Period.
   * @param {string} time Time in the period.
   * @param {FakeRandom} random Random stream.
   * @returns {FakeGoal} The goal.
   */
  private static goal(
    team: string,
    lineup: number[],
    period: number,
    time: string,
    random: FakeRandom,
  ): FakeGoal {
    const skaters = FakeLeague.skaters(lineup);
    const weighted = [
      ...skaters.slice(
        0,
        12,
      ),
      ...skaters.slice(
        0,
        12,
      ),
      ...skaters,
    ];
    const scorer = random.pick(weighted);
    const helpers = random.shuffle(skaters.filter((id: number): boolean => (id !== scorer)));
    const strength = random.next();

    return {
      period,
      time,
      team,
      scorer,
      assists: helpers.slice(
        0,
        random.pick([0, 1, 2, 2, 2]),
      ),
      strength: strength < 0.75 ? 'ev' : (strength < 0.95 ? 'pp' : 'sh'),
      shotType: random.pick(FakeLeague.SHOT_TYPES),
      awayScore: 0,
      homeScore: 0,
    };
  }

  /**
   * A shootout: three rounds, then sudden death until one side leads.
   *
   * @param {FakeGame} game The game.
   * @param {Record<'away' | 'home', number[]>} dressed Lineups.
   * @param {FakeRandom} random Random stream.
   * @returns {FakeShootoutAttempt[]} The attempts.
   */
  private static shootout(
    game: FakeGame,
    dressed: Record<'away' | 'home', number[]>,
    random: FakeRandom,
  ): FakeShootoutAttempt[] {
    const attempts: FakeShootoutAttempt[] = [];
    const scored = {
      away: 0,
      home: 0,
    };
    const taken = {
      away: 0,
      home: 0,
    };

    for (let round = 1; ; round++) {
      for (const side of ['away', 'home'] as const) {
        const goal = random.chance(0.35);

        scored[side] += goal ? 1 : 0;
        taken[side]++;
        attempts.push({
          sequence: attempts.length + 1,
          team: game[side],
          player: FakeLeague.skaters(dressed[side])[(round - 1) % 12]!,
          scored: goal,
          gameWinner: false,
        });

        const decided = round <= 3
          ? scored.away > scored.home + (3 - taken.home) || scored.home > scored.away + (3 - taken.away)
          : side === 'home' && scored.away !== scored.home;

        if (decided) {
          const winner = scored.away > scored.home ? game.away : game.home;
          const clincher = attempts.filter((attempt: FakeShootoutAttempt): boolean => (attempt.team === winner && attempt.scored)).at(-1)!;

          clincher.gameWinner = true;

          return attempts;
        }
      }
    }
  }

  /**
   * Random penalties, with an occasional bench minor.
   *
   * @param {FakeGame} game The game.
   * @param {Record<'away' | 'home', number[]>} dressed Lineups.
   * @param {FakeRandom} random Random stream.
   * @returns {FakePenalty[]} Penalties in order.
   */
  private static penalties(
    game: FakeGame,
    dressed: Record<'away' | 'home', number[]>,
    random: FakeRandom,
  ): FakePenalty[] {
    const penalties: FakePenalty[] = [];
    const count = random.int(
      2,
      6,
    );

    for (let index = 0; index < count; index++) {
      const side = random.chance(0.5) ? 'away' : 'home';
      const other = side === 'away' ? 'home' : 'away';
      const period = random.int(
        1,
        3,
      );
      const time = random.clock();

      penalties.push(random.chance(0.1) ? {
        period,
        time,
        team: game[side],
        type: 'BEN',
        descKey: 'too-many-men-on-the-ice',
        duration: 2,
        servedBy: random.pick(FakeLeague.skaters(dressed[side])),
      } : {
        period,
        time,
        team: game[side],
        type: 'MIN',
        descKey: random.pick(FakeLeague.INFRACTIONS),
        duration: 2,
        player: random.pick(FakeLeague.skaters(dressed[side])),
        drawnBy: random.pick(FakeLeague.skaters(dressed[other])),
      });
    }

    return penalties.sort((a: FakePenalty, b: FakePenalty): number => (a.period - b.period || a.time.localeCompare(b.time)));
  }

  /**
   * Player lines that agree with the goals and penalties.
   *
   * @param {FakeGame} game The game.
   * @param {Record<'away' | 'home', number[]>} dressed Lineups.
   * @param {FakeGoal[]} goals Goals in order.
   * @param {FakePenalty[]} penalties Penalties.
   * @param {{ away: number, home: number, endedIn: EndedIn }} final Final score.
   * @param {FakeRandom} random Random stream.
   * @returns {Map<number, FakeLine>} Lines by player ID.
   */
  private static lines(
    game: FakeGame,
    dressed: Record<'away' | 'home', number[]>,
    goals: FakeGoal[],
    penalties: FakePenalty[],
    final: { away: number, home: number, endedIn: EndedIn },
    random: FakeRandom,
  ): Map<number, FakeLine> {
    const lines = new Map<number, FakeLine>();
    const winner = final.away > final.home ? game.away : game.home;
    const loserScore = Math.min(
      final.away,
      final.home,
    );
    const winning = final.endedIn === 'SO' ? undefined : goals.filter((goal: FakeGoal): boolean => (goal.team === winner))[loserScore];

    for (const side of ['away', 'home'] as const) {
      const team = game[side];
      const skaters = FakeLeague.skaters(dressed[side]);

      for (const [index, playerId] of skaters.entries()) {
        const scored = goals.filter((goal: FakeGoal): boolean => (goal.scorer === playerId));
        const assisted = goals.filter((goal: FakeGoal): boolean => (goal.assists.includes(playerId)));
        const powerPlay = [
          ...scored,
          ...assisted,
        ].filter((goal: FakeGoal): boolean => (goal.strength === 'pp'));
        const centre = FakeLeague.player(playerId)?.position === 'C';

        lines.set(
          playerId,
          {
            playerId,
            team,
            goals: scored.length,
            assists: assisted.length,
            powerPlayGoals: scored.filter((goal: FakeGoal): boolean => (goal.strength === 'pp')).length,
            powerPlayPoints: powerPlay.length,
            shorthandedGoals: scored.filter((goal: FakeGoal): boolean => (goal.strength === 'sh')).length,
            gameWinningGoals: winning?.scorer === playerId ? 1 : 0,
            otGoals: scored.filter((goal: FakeGoal): boolean => (goal.period === 4)).length,
            plusMinus: random.int(
              -2,
              2,
            ),
            pim: penalties.filter((penalty: FakePenalty): boolean => (penalty.player === playerId))
              .reduce((total: number, penalty: FakePenalty): number => (total + penalty.duration), 0),
            shots: scored.length + random.int(
              0,
              4,
            ),
            hits: random.int(
              0,
              4,
            ),
            blockedShots: random.int(
              0,
              index < 12 ? 1 : 3,
            ),
            giveaways: random.int(
              0,
              2,
            ),
            takeaways: random.int(
              0,
              2,
            ),
            faceoffPct: centre ? random.int(
              35,
              65,
            ) / 100 : undefined,
            toi: index < 12 ? random.int(
              720,
              1260,
            ) : random.int(
              1080,
              1560,
            ),
            shifts: random.int(
              14,
              28,
            ),
          },
        );
      }
    }

    const sog = (team: string): number => ([...lines.values()].filter((line: FakeLine): boolean => (line.team === team))
      .reduce((total: number, line: FakeLine): number => (total + line.shots), 0));

    for (const side of ['away', 'home'] as const) {
      const team = game[side];
      const opponent = side === 'away' ? game.home : game.away;
      const [starter, backup] = dressed[side].slice(18);
      const allowed = goals.filter((goal: FakeGoal): boolean => (goal.team === opponent)).length;
      const won = team === winner;

      for (const playerId of [starter, backup]) {
        if (playerId === undefined) {
          continue;
        }

        const started = playerId === starter;

        lines.set(
          playerId,
          {
            playerId,
            team,
            goals: 0,
            assists: 0,
            powerPlayGoals: 0,
            powerPlayPoints: 0,
            shorthandedGoals: 0,
            gameWinningGoals: 0,
            otGoals: 0,
            plusMinus: 0,
            pim: 0,
            shots: 0,
            hits: 0,
            blockedShots: 0,
            giveaways: 0,
            takeaways: 0,
            toi: started ? (final.endedIn === 'REG' ? 3600 : 3900) : 0,
            shifts: started ? 1 : 0,
            starter: started,
            shotsAgainst: started ? sog(opponent) : 0,
            goalsAgainst: started ? allowed : 0,
            decision: started ? (won ? 'W' : (final.endedIn === 'REG' ? 'L' : 'O')) : undefined,
          },
        );
      }
    }

    return lines;
  }
}
