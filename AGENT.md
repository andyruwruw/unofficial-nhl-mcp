# NHL MCP

An MCP server that lets Claude (as a remote custom connector) and other agents fetch NHL data. TypeScript, pnpm.

The NHL has no public, documented API for third parties. This project uses the NHL's own internal endpoints, which are undocumented and can change without notice. The README must state that the project is not affiliated with the NHL, and the code must tolerate upstream changes.

## Transport and hosting

- One core, two entry points: stdio for local agents (Claude Code, Claude Desktop) and Streamable HTTP for the Claude connector.
- Stateless server, no auth.
- Self-hosted Node process, packaged as a multi-stage Docker image (Node 22 alpine, `pnpm deploy --prod`).
- Serves plain HTTP on one port with `/mcp` and `/healthz`. Public HTTPS comes from a Cloudflare Tunnel; the app never handles TLS.

## Upstream APIs

- `api-web.nhle.com/v1` backs most tools (schedule, scores, standings, rosters, players, gamecenter, playoffs, draft).
- `api.nhle.com/stats/rest` backs leaderboard queries and shift charts. Tools take structured inputs and build the `cayenneExp` query; agents never write it.
- `records.nhl.com/site/api` backs franchise history and awards (same cayenne query style).
- Third parties, for data the NHL doesn't publish: ESPN's public NHL endpoints (`site.api.espn.com`) for injuries and news, and MoneyPuck's season summary CSVs for advanced stats and line combinations. MoneyPuck allows non-commercial use with credit, so its results carry a `source` credit line. Any tool can be turned off with `DISABLED_TOOLS`.
- Every request sends a descriptive User-Agent: `unofficial-nhl-mcp/<version> (+<repo URL>)`.
- At most 4 concurrent upstream requests.

## Tools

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

Out of scope (reachable through `raw_request`): team-level NHL Edge data, records site milestones.

### MCP surface

- Tools only. No resources or prompts in v1.
- Every tool sets `readOnlyHint: true`, `openWorldHint: true` and a human-readable `title`.

### Output

- Every tool declares a Zod `outputSchema` and returns `structuredContent`, plus the same compact JSON in a `content` text block for clients that only read text.
- Parsing passes unknown fields through so upstream additions don't break anything.
- Outputs carry an optional `notes` array explaining results that would otherwise mislead: empty results, projected brackets, ignored filters, ambiguous names resolved to the only active player, and long player absences (with a prompt to search the web).
- Tool inputs are strict: unknown fields are rejected, so a typo can't silently drop a filter.

## Input conventions

### Dates and time zones

- `date` accepts `YYYY-MM-DD`, `today`, `yesterday` or `tomorrow`, with an optional `timezone` (IANA name).
- Relative dates resolve in `America/New_York` by default, matching how the NHL assigns game dates. `NHL_DEFAULT_TZ` overrides the default.
- Responses give game times both as UTC ISO strings and in the resolved time zone.

### Seasons

- Accepts `2025-26`, `2025` or `20252026`, normalized internally to the NHL format.
- The default is the current season, read from the NHL `season` endpoint and cached. It is never computed from the calendar.

### Teams

- The canonical team list (abbreviation, full name, city, common name) is built at runtime from NHL data and cached for 24 h, so new or renamed franchises appear without a release.
- A hard-coded alias table adds nicknames the NHL doesn't supply (Habs, Bolts, Sens, Canes, Avs, Pens, Isles) and historical names for past seasons (Coyotes/`ARI`).
- Matching ignores case and accents. If more than one team matches, return an error listing the candidates instead of guessing.

## Caching

- In-process LRU (`lru-cache`) behind an abstract `CacheStore`, with `MemoryCacheStore` as the v1 implementation. Shared by both transports.
- TTLs by data type:
  - Live games and today's scores: about 15 s
  - Final games (boxscore, play-by-play): 24 h
  - Schedule and standings: 5 min
  - Rosters, player landing pages and stats: 1 h
  - Search results, current season, draft data: 6 to 24 h
- A game's `gameState` decides whether it counts as live or final (`FINAL`/`OFF` means final).
- Concurrent identical requests share one in-flight fetch.
- Disk tier for immutable data, enabled by `CACHE_DIR`: a `LayeredCacheStore` checks memory, then a `DiskCacheStore`, promoting disk hits into memory. Immutable entries never go stale and are never refetched. Only these count as immutable:
  - Gamecenter responses for games in state `OFF` (official; `FINAL` can still get stat corrections), and score dates where every game is `OFF`.
  - Rosters, club schedules, club stats and player game logs for seasons before the current one.
  - Draft picks for an explicit year once the draft state is `over`.
- The disk tier is capped by `CACHE_DIR_MAX_MB`; past it, the least recently used files are deleted (recency survives restarts through file modification times). `CACHE_MAX_MB` optionally caps the memory tier by approximate JSON size as well as entry count.
- Disk write failures are logged and ignored; the disk tier is only an optimization.

## Errors and resilience

- 10 s timeout per upstream request.
- Up to 2 retries with jittered backoff, only on network errors, 429 and 5xx. Never retry other 4xx responses.
- Stale-if-error: if a refresh fails and an expired cache entry exists, serve it with `stale: true` and `fetchedAt`.
- Agent-facing failures are tool results with `isError: true` and an actionable message, e.g. "No game found for TOR on 2026-12-08. TOR's nearest games: 12-06 vs BOS, 12-10 @ MTL." JSON-RPC errors are only for protocol problems such as invalid params.
- Schema drift: if parsing a field we depend on fails, log a warning with the endpoint and return whatever parsed.

## Configuration and operations

- Configuration comes from env vars only, validated with Zod at startup:

| Variable | Default |
|---|---|
| `PORT` | `3000` |
| `NHL_DEFAULT_TZ` | `America/New_York` |
| `RATE_LIMIT_PER_MIN` | `60` |
| `CACHE_MAX_ENTRIES` | `2000` |
| `CACHE_MAX_MB` | unset (entry count only) |
| `CACHE_DIR` | unset (memory only) |
| `CACHE_DIR_MAX_MB` | `500` |
| `DISABLED_TOOLS` | unset (every tool on) |
| `LOG_LEVEL` | `info` |

- Logging uses `pino` with JSON lines, always written to stderr, since stdout belongs to the MCP protocol in stdio mode. Each upstream call logs URL, status, latency and whether it was a cache hit, stale or miss.
- Rate limiting applies only in HTTP mode: an in-memory per-IP token bucket keyed on the `CF-Connecting-IP` header, returning 429 with `Retry-After`.
- No metrics or tracing in v1. `/healthz` plus logs is enough.

## Project structure

A single package published to npm. The `bin` (`src/cli.ts`) defaults to stdio and starts the HTTP server with `--http`. Built with `tsup` (ESM, Node 22+). The HTTP side uses `express` 5 with the MCP SDK's `StreamableHTTPServerTransport` in stateless mode, building a fresh `McpServer` per request over shared services.

```
src/
  cli.ts      entry point
  config.ts   Config (env validation), logger.ts, version.ts
  nhl/        NhlClient (fetch, retry, cache), NhlApi (abstract), WebApi, StatsApi, RecordsApi, EspnApi, MoneyPuckApi, CayenneQueryBuilder, CachePolicy, schemas/
  cache/      CacheStore (abstract), MemoryCacheStore, DiskCacheStore, LayeredCacheStore, RequestCoalescer
  resolve/    TeamResolver, PlayerResolver, DateResolver, SeasonResolver, InjuryReport
  tools/      NhlTool<In, Out> (abstract), one class per tool, ToolRegistry, format/
  server/     NhlServices, McpServerFactory, StdioServer, HttpServer, RateLimiter
test/
  unit/       pure unit tests
  nhl/ resolve/ tools/ server/   tests against the fake NHL API
  live/       contract tests against the live API
  support/    TestNhl, TestServer, fake-nhl/ (FakeFetch and a generated fake league)
```

## Testing

All tests use `vitest` and live in `test/`, not next to the source.

- **Unit tests:** resolvers (teams, dates and time zones, seasons), cache, retry logic.
- **Fake API tests:** each tool runs against a fake `fetch` that serves a seeded, invented league (real team identities, made-up players, games, stats and drafts) for every upstream, including the records site, ESPN and MoneyPuck. The output is checked against its Zod output schema and a snapshot. No real NHL responses are stored in the repo. Runs in CI on every change.
- **Live contract tests:** `pnpm test:live` calls the real endpoints and validates them against our schemas. Not part of default CI; runs on a weekly GitHub Actions cron to catch drift.
- **Smoke test:** starts the server through the SDK's in-memory client transport and calls `tools/list` and one tool.

## Distribution

- Published to npm as `unofficial-nhl-mcp`, MIT licensed.
- The Claude connector is a standard remote MCP server added by URL; nothing connector-specific beyond that.

## Releasing

1. Bump `version` in `package.json`.
2. `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
3. `pnpm pack` and check that the tarball holds only `dist/`, `README.md`, `LICENSE` and `package.json`.
4. `npm publish`
5. Tag the release: `git tag v<version>` and push the tag.
