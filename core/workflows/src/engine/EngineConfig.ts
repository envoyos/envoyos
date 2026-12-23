/**
 * Workflow engine settings: the runner address, the engine database credentials and its pool.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { enginePoolLimit, poolTimeout } from "@envoyos/database/DatabaseConfig"
import { Config, Effect, FileSystem, Option, Redacted, Schema } from "effect"
import { RunnerAddress } from "effect/cluster"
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

/**
 * The engine database connection: `ENGINE_DATABASE_URL`, or the `engine` role on the `postgres` host with its
 * password read from `ENGINE_PASSWORD_FILE`.
 * @internal
 */
export const connection = Effect.gen(function*() {
  const path = yield* Config.option(Config.String("ENGINE_PASSWORD_FILE"))
  if (Option.isNone(path)) return { url: yield* Config.Redacted("ENGINE_DATABASE_URL") }

  const fs = yield* FileSystem.FileSystem
  const password = Redacted.make((yield* fs.readFileString(path.value)).trimEnd())

  return { host: "postgres", username: "engine", database: "engine", password }
})

/**
 * Engine pool size and its acquire, statement and idle timeouts. The timeouts default to 5, 15 and 60 seconds.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const enginePoolConfig = Config.all({
  maxConnections: enginePoolLimit,
  acquireTimeout: poolTimeout("ENGINE_ACQUIRE_TIMEOUT", 5),
  statementTimeout: poolTimeout("ENGINE_STATEMENT_TIMEOUT", 15),
  idleTimeout: poolTimeout("ENGINE_IDLE_TIMEOUT", 60)
})

/**
 * How often a runner refreshes its shard assignments, in milliseconds, from `ENGINE_REFRESH_MS`. The default of 15 s
 * suits one runner, whose assignments never move. Lower it when several runners share the shards.
 * @internal
 */
export const assignmentRefresh = Config.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 1000, maximum: 15000 })),
  "ENGINE_REFRESH_MS"
).pipe(Config.withDefault(15000))
