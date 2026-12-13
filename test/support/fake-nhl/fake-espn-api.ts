// Local Imports
import { FakeRandom } from './fake-random';
import { FakeLeague } from './fake-league';

// Types
import type {
  FakePlayer,
  FakeGame,
  FakeTeam,
} from './fake-league';
import type { FakeResponse } from './fake-web-api';

/**
 * Serves ESPN's NHL injuries, news and teams endpoints from the fake league. ESPN uses its own team IDs and some different abbreviations, and drops accents from names.
 */
export class FakeEspnApi {
  /**
   * ESPN abbreviations that differ from the NHL's.
   */
  private static readonly ABBREVIATIONS: Readonly<Record<string, string>> = {
    NJD: 'NJ',
    TBL: 'TB',
    LAK: 'LA',
    SJS: 'SJ',
    UTA: 'UTAH',
  };

  /**
   * Injured players: ID, status, body part, detail, return date and note.
   */
  private static readonly INJURED: readonly (readonly [number, string, string, string, string, string])[] = [
    [8990002, 'Injured Reserve', 'Lower Body', '', '2027-01-15', 'Hallberg (lower body) was placed on injured reserve, the team announced.'],
    [8990004, 'Day-To-Day', 'Upper Body', '', '2026-12-13', 'Brennan (upper body) is day-to-day after leaving the last game.'],
  ];

  /**
   * Answers an ESPN request.
   *
   * @param {URL} url Request URL.
   * @returns {FakeResponse | undefined} The response, or undefined if no route matches.
   */
  static respond(url: URL): FakeResponse | undefined {
    const path = url.pathname.replace(
      /^\/apis\/site\/v2\/sports\/hockey\/nhl\//,
      '',
    );

    switch (path) {
      case 'injuries':
        return FakeEspnApi.ok(FakeEspnApi.injuries());
      case 'teams':
        return FakeEspnApi.ok(FakeEspnApi.teams());
      case 'news':
        return FakeEspnApi.ok(FakeEspnApi.news(
          Number(url.searchParams.get('limit') ?? 10),
          url.searchParams.get('team') ?? undefined,
        ));
      default:
        return undefined;
    }
  }

  /**
   * A 200 response.
   *
   * @param {unknown} body Body.
   * @returns {FakeResponse} The response.
   */
  private static ok(body: unknown): FakeResponse {
    return {
      status: 200,
      body,
    };
  }

  /**
   * A team name the way ESPN writes it.
   *
   * @param {FakeTeam} team Team.
   * @returns {string} The name without accents.
   */
  private static teamName(team: FakeTeam): string {
    return team.name.normalize('NFD').replace(
      /[̀-ͯ]/g,
      '',
    );
  }

  /**
   * The injury report grouped by team.
   *
   * @returns {Record<string, unknown>} The report.
   */
  private static injuries(): Record<string, unknown> {
    const entries = FakeEspnApi.INJURED.map(([id, status, type, detail, returnDate, note]: readonly [number, string, string, string, string, string]): [FakePlayer, Record<string, unknown>] => {
      const player = FakeLeague.player(id)!;

      return [
        player,
        {
          id: String(id),
          status,
          date: `${FakeLeague.addDays(
            FakeLeague.TODAY,
            -1,
          )}T18:00Z`,
          shortComment: note,
          longComment: `${note} More details will follow.`,
          athlete: {
            displayName: `${player.first} ${player.last}`,
            position: {
              abbreviation: player.position,
            },
          },
          type: {
            description: status.toLowerCase(),
          },
          details: {
            type,
            detail: detail || undefined,
            returnDate,
          },
        },
      ];
    });
    const teams = [...new Set(entries.map(([player]: [FakePlayer, Record<string, unknown>]): string => (player.team!)))];

    return {
      status: 'success',
      injuries: teams.map((abbrev: string): Record<string, unknown> => ({
        id: String(FakeLeague.team(abbrev)!.id),
        displayName: FakeEspnApi.teamName(FakeLeague.team(abbrev)!),
        injuries: entries.filter(([player]: [FakePlayer, Record<string, unknown>]): boolean => (player.team === abbrev))
          .map(([, injury]: [FakePlayer, Record<string, unknown>]): Record<string, unknown> => (injury)),
      })),
    };
  }

  /**
   * ESPN's team list.
   *
   * @returns {Record<string, unknown>} The teams.
   */
  private static teams(): Record<string, unknown> {
    return {
      sports: [
        {
          leagues: [
            {
              teams: FakeLeague.teams().map((team: FakeTeam): Record<string, unknown> => ({
                team: {
                  id: String(100 + team.id),
                  abbreviation: FakeEspnApi.ABBREVIATIONS[team.abbrev] ?? team.abbrev,
                  displayName: FakeEspnApi.teamName(team),
                },
              })),
            },
          ],
        },
      ],
    };
  }

  /**
   * Recaps of recent games, plus a highlight video for each, newest first.
   *
   * @param {number} limit Most articles.
   * @param {string} [teamId] ESPN team ID.
   * @returns {Record<string, unknown>} The news.
   */
  private static news(
    limit: number,
    teamId?: string,
  ): Record<string, unknown> {
    const team = teamId ? FakeLeague.teams().find((candidate: FakeTeam): boolean => (String(100 + candidate.id) === teamId)) : undefined;
    const games = FakeLeague.games().filter((game: FakeGame): boolean => (game.gameType === 2 && FakeLeague.isFinal(game) && (!team || game.away === team.abbrev || game.home === team.abbrev)))
      .reverse();
    const articles = games.flatMap((game: FakeGame): Record<string, unknown>[] => {
      const result = FakeLeague.result(game)!;
      const [winner, loser] = result.awayScore > result.homeScore ? [game.away, game.home] : [game.home, game.away];
      const random = new FakeRandom(
        'news',
        game.id,
      );
      const categories = [
        {
          type: 'league',
          description: 'NHL',
        },
        ...[winner, loser].map((abbrev: string): Record<string, unknown> => ({
          type: 'team',
          description: FakeEspnApi.teamName(FakeLeague.team(abbrev)!),
        })),
      ];
      const published = `${FakeLeague.addDays(
        game.date,
        1,
      )}T0${random.int(
        3,
        5,
      )}:00:00Z`;

      return [
        {
          type: 'Recap',
          headline: `${FakeLeague.team(winner)!.common} beat the ${FakeLeague.team(loser)!.common} ${Math.max(result.awayScore, result.homeScore)}-${Math.min(result.awayScore, result.homeScore)}`,
          description: `${String.fromCharCode(0x2014)} The ${FakeLeague.team(winner)!.common} won on ${game.date}.`,
          published,
          links: {
            web: {
              href: `https://www.espn.com/nhl/story/_/id/${game.id}`,
            },
          },
          categories,
        },
        {
          type: 'Media',
          headline: `${FakeLeague.team(game.away)!.name} vs. ${FakeLeague.team(game.home)!.name}: Game Highlights`,
          published,
          categories,
        },
      ];
    });

    return {
      header: 'NHL News',
      articles: articles.slice(
        0,
        limit,
      ),
    };
  }
}
