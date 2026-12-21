/**
 * Runtime connection credentials and bounded pool settings.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, ConfigProvider, Duration, Effect, FileSystem, Option, Path, Redacted, Schema } from "effect"

const boundedDuration = Schema.DurationFromString.check(Schema.makeFilter((duration) => {
  const ms = Duration.toMillis(duration)
  return Number.isInteger(ms) && ms >= 1 && ms <= 2147483647
}))

/** @internal */
export const poolTimeout = (name: string, seconds: number) =>
  Config.schema(boundedDuration, name).pipe(Config.withDefault(Duration.seconds(seconds)))

/** @internal */
export const corePoolDefault = 8

/** @internal */
export const enginePoolDefault = 5

/** @internal */
export const enginePoolLimit = Config.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 3, maximum: 64 })),
  "ENGINE_POOL_MAX"
).pipe(Config.withDefault(enginePoolDefault))

/**
 * The Core database name. Migrations and the startup check refuse any other target.
 *
 * @category configuration
 * @stability unstable
 * @since 0.0.1
 */
export const databaseName = Config.String("DATABASE_NAME").pipe(Config.withDefault("workspace"))

/** @internal */
export const corePoolLimit = Config.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 64 })),
  "DATABASE_POOL_MAX"
).pipe(Config.withDefault(corePoolDefault))

const connection = Effect.fnUntraced(function*(role: "runtime" | "migrator") {
  const file = yield* Config.option(
    Config.String(role === "runtime" ? "RUNTIME_PASSWORD_FILE" : "MIGRATOR_PASSWORD_FILE")
  )

  if (Option.isNone(file)) {
    return { url: yield* Config.Redacted(role === "runtime" ? "DATABASE_URL" : "DATABASE_MIGRATION_URL") }
  }

  const host = yield* Config.String("DATABASE_HOST").pipe(Config.withDefault("postgres"))
  const port = yield* Config.Port("DATABASE_PORT").pipe(Config.withDefault(5432))
  const database = yield* databaseName

  const fs = yield* FileSystem.FileSystem
  const password = Redacted.make((yield* fs.readFileString(file.value)).trimEnd())

  return { host, port, database, username: role, password }
})

/**
 * Offline recovery and schema changes use the migrator credentials exclusively.
 *
 * @category configuration
 * @stability unstable
 * @since 0.0.1
 */
export const migratorConnection = Effect.gen(function*() {
  return {
    ...yield* connection("migrator"),
    acquireTimeout: "10 seconds",
    connectTimeout: "10 seconds",
    idleTimeout: "60 seconds",
    startupParameters: { lock_timeout: "30s", statement_timeout: "5min" }
  } as const
})

/**
 * Pool limits and runtime credentials. A mounted password file takes precedence over the connection URL, and then
 * `DATABASE_HOST`, `DATABASE_PORT` and `DATABASE_NAME` locate the server.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const databaseConfig = Effect.gen(function*() {
  const credentials = yield* connection("runtime")
  const maxConnections = yield* corePoolLimit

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
    // A transaction stuck behind a hung call loses its locks instead of holding them until the process exits.
    startupParameters: {
      statement_timeout: String(Duration.toMillis(statementTimeout)),
      idle_in_transaction_session_timeout: "30s"
    }
  }
})

/**
 * Where migrations live and whether fixture migrations run: `MIGRATIONS_DIRECTORY`,
 * `FIXTURE_MIGRATIONS_DIRECTORY` and `FIXTURES`. Both directories resolve against the working directory.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const migrationsConfig = Effect.gen(function*() {
  const path = yield* Path.Path
  const application = yield* Config.String("MIGRATIONS_DIRECTORY").pipe(Config.withDefault("apps/server/drizzle"))
  const examples = yield* Config.String("FIXTURE_MIGRATIONS_DIRECTORY").pipe(
    Config.withDefault("apps/server/drizzle-fixtures")
  )
  const fixtures = yield* Config.Boolean("FIXTURES").pipe(Config.withDefault(false))

  return { application: path.resolve(application), examples: path.resolve(examples), fixtures }
})

/**
 * The migrator URL of the local development database, from `PG_PORT` and `MIGRATOR_PASSWORD` in
 * `.env.dev.local`.
 *
 * @internal
 */
export const localMigratorUrl = Effect.gen(function*() {
  const provider = yield* ConfigProvider.fromDotEnv({ path: ".env.dev.local" })
  const port = yield* Config.Port("PG_PORT").parse(provider)
  const password = yield* Config.Redacted("MIGRATOR_PASSWORD").parse(provider)

  const url = new URL("postgresql://migrator@127.0.0.1:" + port + "/workspace")
  url.password = Redacted.value(password)

  return Redacted.make(url.href)
})
