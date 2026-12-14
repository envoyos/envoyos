/**
 * Runtime connection credentials and bounded pool settings.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Duration, Effect, FileSystem, Option, Redacted, Schema } from "effect"

const boundedDuration = Schema.DurationFromString.check(Schema.makeFilter((duration) => {
  const ms = Duration.toMillis(duration)
  return Number.isInteger(ms) && ms >= 1 && ms <= 2147483647
}))

/** @internal */
export const poolTimeout = (name: string, seconds: number) =>
  Config.schema(boundedDuration, name).pipe(Config.withDefault(Duration.seconds(seconds)))

const connection = Effect.fnUntraced(function*(role: "runtime" | "migrator") {
  const file = yield* Config.option(
    Config.String(role === "runtime" ? "RUNTIME_PASSWORD_FILE" : "MIGRATOR_PASSWORD_FILE")
  )

  if (Option.isNone(file)) {
    return { url: yield* Config.Redacted(role === "runtime" ? "DATABASE_URL" : "DATABASE_MIGRATION_URL") }
  }

  const fs = yield* FileSystem.FileSystem
  const password = Redacted.make((yield* fs.readFileString(file.value)).trimEnd())

  return { host: "postgres", port: 5432, database: "workspace", username: role, password }
})

/**
 * Offline recovery and schema changes use the migrator credentials exclusively.
 *
 * @category configuration
 * @stability unstable
 * @since 0.0.1
 */
export const migratorConnection = connection("migrator")

/**
 * Pool limits and runtime credentials. A mounted password file takes precedence over the connection URL.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const databaseConfig = Effect.gen(function*() {
  const credentials = yield* connection("runtime")
  const maxConnections = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 64 })),
    "DATABASE_POOL_MAX"
  ).pipe(Config.withDefault(10))

  const acquireTimeout = yield* poolTimeout("DATABASE_ACQUIRE_TIMEOUT", 5)
  const statementTimeout = yield* poolTimeout("DATABASE_STATEMENT_TIMEOUT", 15)
  const idleTimeout = yield* poolTimeout("DATABASE_IDLE_TIMEOUT", 60)

  return {
    ...credentials,
    maxConnections,
    acquireTimeout,
    idleTimeout,
    connectTimeout: acquireTimeout,
    applicationName: "runtime",
    startupParameters: { statement_timeout: String(Duration.toMillis(statementTimeout)) }
  }
})
