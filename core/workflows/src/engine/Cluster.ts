/**
 * Private transport and isolated execution persistence.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as NodeClusterSocket from "@effect/platform-node/NodeClusterSocket"
import * as PgClient from "@effect/sql-pg/PgClient"
import { enginePoolLimit, poolTimeout } from "@envoyos/database/DatabaseConfig"
import { Config, Context, Duration, Effect, FileSystem, Layer, Option, Redacted, Schema } from "effect"
import { ClusterWorkflowEngine, RunnerAddress } from "effect/cluster"
import { isIPv4 } from "node:net"

const host = Schema.String.check(
  Schema.makeFilter((ip) => isIPv4(ip) && /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip))
)

/**
 * Resolves a private or loopback IPv4 runner endpoint.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const runnerAddress = Effect.gen(function*() {
  const name = yield* Config.schema(host, "RUNNER_HOST").pipe(Config.withDefault("127.0.0.1"))
  const port = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 65535 })),
    "RUNNER_PORT"
  ).pipe(Config.withDefault(34431))

  return RunnerAddress.make(name, port)
})

const connection = Effect.gen(function*() {
  const path = yield* Config.option(Config.String("ENGINE_PASSWORD_FILE"))
  if (Option.isNone(path)) return { url: yield* Config.Redacted("ENGINE_DATABASE_URL") }

  const fs = yield* FileSystem.FileSystem
  const password = Redacted.make((yield* fs.readFileString(path.value)).trimEnd())

  return { host: "postgres", username: "engine", database: "engine", password }
})

/**
 * The engine connection targets the wrong database, role or namespace.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UnexpectedEngineDatabase
  extends Schema.TaggedError<UnexpectedEngineDatabase>()("UnexpectedEngineDatabase", {})
{}

/** @internal */
export const enginePoolConfig = Config.all({
  maxConnections: enginePoolLimit,
  acquireTimeout: poolTimeout("ENGINE_ACQUIRE_TIMEOUT", 5),
  statementTimeout: poolTimeout("ENGINE_STATEMENT_TIMEOUT", 15),
  idleTimeout: poolTimeout("ENGINE_IDLE_TIMEOUT", 60)
})

const pool = Layer.unwrap(Effect.gen(function*() {
  const credentials = yield* connection
  const { statementTimeout, ...settings } = yield* enginePoolConfig

  return PgClient.layer({
    ...credentials,
    ...settings,
    applicationName: "engine",
    startupParameters: { statement_timeout: String(Duration.toMillis(statementTimeout)) },
    connectTimeout: settings.acquireTimeout
  })
})).pipe(Layer.tap((context) =>
  Effect.gen(function*() {
    // Effect installs its tables at startup. Reject a swapped URL before any DDL.
    const sql = Context.get(context, PgClient.PgClient)
    const [target] = yield* sql<{ database: string; role: string; schema: string }>`
      SELECT current_database() AS database, current_user AS role, current_schema() AS schema
    `
    if (
      target.database !== "engine" || target.role !== "engine" || target.schema !== "engine"
    ) {
      return yield* new UnexpectedEngineDatabase()
    }
  })
))

/** @internal */
export const assignmentRefresh = Config.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 1000, maximum: 15000 })),
  "ENGINE_REFRESH_MS"
).pipe(Config.withDefault(5000))

/**
 * Provides SQL-backed runner coordination and workflow persistence for assigned shards. Idle runners poll the engine
 * database for persisted messages every `workerPollMs` and for shard assignments every `ENGINE_REFRESH_MS`. A
 * dispatch to a live runner travels over the runner socket, so neither interval delays it.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const cluster = (address: RunnerAddress.RunnerAddress, groups: ReadonlyArray<string>, workerPollMs: number) =>
  Layer.unwrap(Effect.map(assignmentRefresh, (refresh) =>
    ClusterWorkflowEngine.layer.pipe(
      Layer.provideMerge(NodeClusterSocket.layer({
        storage: "sql",
        shardingConfig: {
          runnerAddress: Option.some(address),
          runnerListenAddress: Option.some(address),
          availableShardGroups: ["default", "scheduler"],
          assignedShardGroups: groups,
          shardsPerGroup: 64,
          // The runner refreshes at min(interval, expiration / 3), so a shorter expiry would silently shorten the
          // interval. 30 s keeps three refresh attempts before a failing runner gives up its shards, and leaves 20 s
          // between a missed refresh and expiry (12 s at the old 3 s and 15 s). Expiry bounds the failover pause.
          shardLockRefreshInterval: "10 seconds",
          shardLockExpiration: "30 seconds",
          runnerHealthCheckInterval: "5 seconds",
          entityMessagePollInterval: workerPollMs,
          refreshAssignmentsInterval: refresh,
          entityTerminationTimeout: "4 seconds",
          preemptiveShutdown: true
        }
      })),
      Layer.provide(pool)
    )))
