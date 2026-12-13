# unofficial-nhl-mcp

MCP server for Claude and other agents to fetch NHL data: scores, schedules, game details, standings, players, teams, stat leaders, playoffs, the draft, player tracking, franchise history, awards, betting odds, injuries, news and advanced stats.

There's isn't a public official NHL API, this project uses the NHL's internal endpoints that it uses for its own services, so no commitment it will continue to work. This is just an unofficial wrapper.

This provides a `stdio` for local agents, and a streamable HTTP for Claude connector. It's a stateless server with no auth, and two endpoints. My plan was to use Cloudflare Tunnel. I don't really have plans on publically hosting this for others.

## APIs used

Any tool can be turned off with `DISABLED_TOOLS`. Every request sends a descriptive User-Agent: `unofficial-nhl-mcp/<version> (+<repo URL>)`. At most 4 concurrent upstream requests.

- `api-web.nhle.com/v1` backs most tools (schedule, scores, standings, rosters, players, gamecenter, playoffs, draft).
- `api.nhle.com/stats/rest` backs leaderboard queries and shift charts. Tools take structured inputs and build the `cayenneExp` query.
- `records.nhl.com/site/api` backs franchise history and awards (same cayenne query style).
- Third parties, for data the NHL doesn't publish: 
  - ESPN's public NHL endpoints (`site.api.espn.com`) for injuries and news
  - MoneyPuck's season summary CSVs for advanced stats and line combinations. MoneyPuck allows non-commercial use with credit, so its results carry a `source` credit line. 

## Tools

Every tool is read-only and returns structured JSON (with the same JSON as text for clients that only read text). Tools accept team names, cities, nicknames or abbreviations ("Leafs", "Toronto", "TOR") and player names ("McDavid"), so agents rarely need IDs.

# Tools

Tools are task-oriented, not 1:1 endpoint wrappers. They resolve team and player names and relative dates, and return trimmed, agent-friendly JSON. Tools with large payloads offer a `detail` or `fields` option.

| Tool | Answers | Backing |
|---|---|---|
| `search_players` | Who is X, player IDs | search API |
| `get_player` | Bio, current and career stats, last 5 games | `player/{id}/landing` |
| `get_player_game_log` | Game-by-game log for a season | `player/{id}/game-log` |
| `get_team_roster` | Roster for a team and season | `roster/{team}/{season}` |
| `get_team_schedule` | A team's games (upcoming, past, or by month) | `club-schedule*` |
| `get_schedule` | League-wide games for a date or week | `schedule/{date}` |
| `get_scores` | Live and final scores for a date | `score/{date}` |
| `get_game` | Summary, boxscore, scoring, TV broadcasts; `detail` adds play-by-play. Accepts `gameId` or `team + date` | `gamecenter/*` |
| `get_game_shifts` | Per-player shifts, ice time and most frequent linemates for a game | stats REST `shiftcharts` |
| `get_betting_odds` | Partner sportsbook moneyline, puck line, totals with implied probabilities | `partner-game/{country}/now` |
| `get_player_tracking` | NHL Edge: speeds, distance, shot locations, zone time, percentiles | `edge/{skater,goalie}-detail` |
| `get_league_leaders` | Leaders in every standard category at once | `{skater,goalie}-stats-leaders` |
| `get_franchise_history` | Franchise names, all-time record, Cups, captains, coaches, GMs, retired numbers, career leaders | records site |
| `get_awards` | Trophy winners and finalists by trophy, player or season | records site |
| `get_injuries` | Injury report with status and expected return | ESPN |
| `get_news` | Recent headlines, league-wide or by team | ESPN |
| `get_advanced_stats` | xG, Corsi, GSAx and line combinations by situation | MoneyPuck CSVs |
| `get_standings` | League, conference or division standings, now or on a date | `standings/*` |
| `get_team_stats` | A team's player stats for a season | `club-stats/*` |
| `get_stat_leaders` | Skater and goalie leaderboards with structured filters | stats REST |
| `get_playoff_bracket` | Bracket and series status | `playoff-bracket`, series |
| `get_draft` | Draft rankings and picks | `draft/*` |
| `raw_request` | Escape hatch for anything else, restricted to the three NHL hosts | any NHL host |

Dates accept `YYYY-MM-DD`, `today`, `yesterday` or `tomorrow`, resolved in `America/New_York` (how the NHL assigns game dates) unless a `timezone` is passed. Seasons accept `2025-26`, `20252026` or `2025` (the season starting in 2025) and default to the current season. Game times come back in UTC and in the resolved time zone.

When a result needs explaining, such as an empty result, a projected playoff bracket, a filter that was ignored or a player who hasn't played in weeks, the output includes a `notes` array. Unknown input fields are rejected rather than ignored.

If the NHL can't be reached but an older cached response exists, tools serve it and add `"stale": true` and `"fetchedAt"` to the output.

## Use it locally

Claude Code

```sh
claude mcp add nhl -- npx -y unofficial-nhl-mcp
```

Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "nhl": {
      "command": "npx",
      "args": ["-y", "unofficial-nhl-mcp"]
    }
  }
}
```

Any other MCP client can run `npx -y unofficial-nhl-mcp` the same way.

## Configuration

All configuration is through environment variables, validated at startup.

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port (HTTP mode only) |
| `NHL_DEFAULT_TZ` | `America/New_York` | Time zone for relative dates and local times when a call doesn't pass one |
| `RATE_LIMIT_PER_MIN` | `60` | Requests per minute per client IP on `/mcp` |
| `CACHE_MAX_ENTRIES` | `2000` | Maximum entries in the in-memory response cache |
| `CACHE_MAX_MB` | unset | Approximate size limit for the in-memory cache, measured as JSON. Unset limits it by entry count only. |
| `CACHE_DIR` | unset | Directory for a persistent cache of data that never changes (official final games, completed drafts, past seasons). Unset keeps everything in memory. The Docker Compose setup sets it to a volume. |
| `CACHE_DIR_MAX_MB` | `500` | Size limit for `CACHE_DIR`. Beyond it the least recently used files are deleted, and fetched again if asked for. |
| `DISABLED_TOOLS` | unset | Comma-separated tool names to leave out, e.g. `get_betting_odds,get_news` |
| `LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent` |

Logs are JSON lines on stderr. Stdout is reserved for the MCP protocol in stdio mode.

## How it treats the NHL API

- Responses are cached in memory with TTLs by data type: about 15 seconds for live games, 24 hours for finished games, 5 minutes for schedules and standings, 1 hour for rosters and player stats.
- With `CACHE_DIR` set, data that can no longer change (games the NHL has marked official, completed drafts, past seasons) is also written to disk, survives restarts, and is never fetched again while it stays within `CACHE_DIR_MAX_MB`.
- Identical concurrent requests share one upstream call, and at most 4 upstream requests run at once.
- Requests time out after 10 seconds and retry up to twice, with jittered backoff, on network errors, 429 and 5xx only.
- Every request sends a User-Agent naming this project and linking to this repository.

## Development

```sh
pnpm install
pnpm dev            # stdio server from source
pnpm dev:http       # HTTP server from source
pnpm lint
pnpm typecheck
pnpm test           # offline: unit tests plus tool tests against a fake NHL API
pnpm build          # dist/cli.js
```

Tool tests run against a fake NHL API in `test/support/fake-nhl/`, which generates an invented league from a fixed seed: the real 32 teams, made-up players, a round-robin 2026-27 schedule with random results, and standings, stats, drafts and brackets derived from them. No real NHL data ships with the repo, and the tests run offline with the same results every time. When a tool needs an endpoint the fake doesn't serve, the test fails with "The fake NHL API has no response for ..."; add a route there.

`pnpm test:live` runs contract tests against the live API and fails if a response no longer matches the schemas the tools depend on. GitHub Actions runs it weekly to catch upstream changes.

See `SPEC.md` for the design and `PLAN.md` for the build plan.

[MIT](LICENSE)
