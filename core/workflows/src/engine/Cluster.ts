/**
 * Private transport and isolated execution persistence.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as NodeClusterSocket from "@effect/platform-node/NodeClusterSocket"
import * as PgClient from "@effect/sql-pg/PgClient"
import { Config, Context, Effect, FileSystem, Layer, Option, Redacted, Schema } from "effect"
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
  const name = yield* Config.schema(host, "ENVOYOS_RUNNER_HOST").pipe(Config.withDefault("127.0.0.1"))
  const port = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 65535 })),
    "ENVOYOS_RUNNER_PORT"
  ).pipe(Config.withDefault(34431))

  return RunnerAddress.make(name, port)
})

const connection = Effect.gen(function*() {
  const path = yield* Config.option(Config.String("ENVOYOS_ENGINE_PASSWORD_FILE"))
  if (Option.isNone(path)) return { url: yield* Config.Redacted("ENVOYOS_ENGINE_DATABASE_URL") }

  const fs = yield* FileSystem.FileSystem
  const password = Redacted.make((yield* fs.readFileString(path.value)).trimEnd())

  return { host: "postgres", username: "envoyos_engine", database: "envoyos_engine", password }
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

const pool = Layer.unwrap(Effect.gen(function*() {
  const credentials = yield* connection
  const maxConnections = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 3, maximum: 64 })),
    "ENVOYOS_ENGINE_POOL_MAX"
  ).pipe(Config.withDefault(8))

  return PgClient.layer({
    ...credentials,
    maxConnections,
    applicationName: "envoyos_engine",
    acquireTimeout: "5 seconds",
    connectTimeout: "5 seconds"
  })
})).pipe(Layer.tap((context) =>
  Effect.gen(function*() {
    // Effect installs its tables at startup. Reject a swapped URL before any DDL.
    const sql = Context.get(context, PgClient.PgClient)
    const [target] = yield* sql<{ database: string; role: string; schema: string }>`
      SELECT current_database() AS database, current_user AS role, current_schema() AS schema
    `
    if (
      target.database !== "envoyos_engine" || target.role !== "envoyos_engine" || target.schema !== "envoyos_engine"
    ) {
      return yield* new UnexpectedEngineDatabase()
    }
  })
))

/**
 * Provides SQL-backed runner coordination and workflow persistence for assigned shards.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const cluster = (address: RunnerAddress.RunnerAddress, groups: ReadonlyArray<string>) =>
  ClusterWorkflowEngine.layer.pipe(
    Layer.provideMerge(NodeClusterSocket.layer({
      storage: "sql",
      shardingConfig: {
        runnerAddress: Option.some(address),
        runnerListenAddress: Option.some(address),
        availableShardGroups: ["default", "scheduler"],
        assignedShardGroups: groups,
        shardsPerGroup: 64,
        shardLockRefreshInterval: "3 seconds",
        shardLockExpiration: "15 seconds",
        runnerHealthCheckInterval: "5 seconds",
        entityMessagePollInterval: "1 second",
        refreshAssignmentsInterval: "1 second",
        entityTerminationTimeout: "4 seconds",
        preemptiveShutdown: true
      }
    })),
    Layer.provide(pool)
  )
